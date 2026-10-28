-- Automatic data feeds (PRD 7.5): connections, sync runs and the files they deliver.
-- Credentials are never stored in these tables: secret_ref only names a server secret / Vault entry,
-- and that column is not readable by signed-in users. The connector-drop storage bucket has no
-- policies on purpose: only the server (service role) can read it.

alter table public.files add column if not exists source text not null default 'upload'
  check (source in ('upload','sftp','clearinghouse','fhir'));
alter table public.files add column if not exists connection_id uuid;

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  type text not null check (type in ('clearinghouse','sftp','fhir')),
  vendor text not null check (length(vendor) between 2 and 60),
  status text not null default 'pending_enrollment'
    check (status in ('pending_enrollment','pending_approval','active','error','disconnected')),
  last_sync_at timestamptz,
  last_error text check (last_error is null or length(last_error) <= 60),
  scopes text[] not null default '{}',
  drop_path text,
  secret_ref text,
  details jsonb not null default '{}'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, type, vendor)
);
alter table public.files add constraint files_connection_fk foreign key (connection_id) references public.connections(id) on delete set null;

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.connections(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  trigger text not null default 'schedule' check (trigger in ('schedule','manual')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  files int not null default 0,
  rows int not null default 0,
  status text not null default 'running' check (status in ('running','ok','partial','failed','skipped')),
  error_code text check (error_code is null or length(error_code) <= 60)
);
create index sync_runs_conn_idx on public.sync_runs (connection_id, started_at desc);

create table public.connection_files (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.connections(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  remote_path text not null,
  remote_version text not null default '',
  file_id uuid references public.files(id) on delete set null,
  received_at timestamptz not null default now(),
  unique (connection_id, remote_path, remote_version)
);

-- secret_ref is deliberately left out of the authenticated column grant.
grant select (id, org_id, type, vendor, status, last_sync_at, last_error, scopes, drop_path, details, created_at, updated_at)
  on public.connections to authenticated;
grant all on public.connections to service_role;
grant select on public.sync_runs to authenticated;
grant all on public.sync_runs to service_role;
grant all on public.connection_files to service_role;

alter table public.connections enable row level security;
alter table public.sync_runs enable row level security;
alter table public.connection_files enable row level security;

-- practice_owner: own org; admin: all; practice_member, coder, sales: none. Writes only through functions.
create policy "Connections: owners own org, admins all" on public.connections for select to authenticated
  using ((public.current_app_role() = 'practice_owner' and org_id = public.my_org_id()) or public.is_admin());
create policy "Sync runs: owners own org, admins all" on public.sync_runs for select to authenticated
  using ((public.current_app_role() = 'practice_owner' and org_id = public.my_org_id()) or public.is_admin());

create or replace function public.connection_request(p_type text, p_vendor text, p_details jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id(); v_id uuid; v_status text; v_scopes text[] := '{}'; v_drop text;
begin
  if v_org is null or public.current_app_role() <> 'practice_owner' then raise exception 'Only the practice owner can set up connections'; end if;
  if not public.has_signed_baa() then raise exception 'Please sign the BAA before connecting a data feed'; end if;
  if p_type = 'sftp' and p_vendor = 'sftp_drop' then
    v_status := 'active'; v_drop := v_org::text || '/inbox/';
  elsif p_type = 'clearinghouse' and p_vendor in ('availity') then
    v_status := 'pending_enrollment';
  elsif p_type = 'fhir' and p_vendor in ('athenahealth','modmed','eclinicalworks') then
    v_status := 'pending_approval';
    v_scopes := array['launch/patient','patient/Patient.read','patient/Encounter.read','patient/Claim.read','patient/ExplanationOfBenefit.read','patient/Coverage.read','offline_access'];
  else raise exception 'Unknown connection type'; end if;
  if pg_column_size(coalesce(p_details, '{}'::jsonb)) > 4000 then raise exception 'Too much detail'; end if;
  insert into connections (org_id, type, vendor, status, scopes, drop_path, details, created_by)
  values (v_org, p_type, p_vendor, v_status, v_scopes, v_drop, coalesce(p_details, '{}'::jsonb), auth.uid())
  on conflict (org_id, type, vendor) do update set
    status = case when connections.status = 'disconnected' then excluded.status else connections.status end,
    details = excluded.details, updated_at = now()
  returning id into v_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'connection_request_' || p_type, 'connections', v_id);
  return v_id;
end $$;

create or replace function public.connection_disconnect(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from connections where id = p_id;
  if v_org is null or not ((public.current_app_role() = 'practice_owner' and v_org = public.my_org_id()) or public.is_admin()) then
    raise exception 'Not allowed'; end if;
  update connections set status = 'disconnected', secret_ref = null, updated_at = now() where id = p_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'connection_disconnect', 'connections', p_id);
end $$;

create or replace function public.admin_connections()
returns table (id uuid, org_id uuid, org_name text, is_test boolean, type text, vendor text, status text, last_sync_at timestamptz,
  last_error text, last_run_status text, last_run_files int, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return query
  select c.id, c.org_id, o.name, o.is_test, c.type, c.vendor, c.status, c.last_sync_at, c.last_error, r.status, r.files, c.created_at
  from connections c join organizations o on o.id = c.org_id
  left join lateral (select s.status, s.files from sync_runs s where s.connection_id = c.id order by s.started_at desc limit 1) r on true
  order by (c.status = 'error' or c.last_error is not null) desc, (c.status like 'pending%') desc, c.updated_at desc;
end $$;

-- Server-only: register a file delivered by a connector with the same gates as an upload.
create or replace function public.register_connector_file(p_connection uuid, p_storage_path text, p_original_name text,
  p_report_type text, p_size_bytes bigint, p_remote_path text, p_remote_version text)
returns uuid language plpgsql security definer set search_path = public as $$
declare c connections; v_id uuid;
begin
  select * into c from connections where id = p_connection;
  if c.id is null or c.status <> 'active' then raise exception 'CONNECTION_NOT_ACTIVE'; end if;
  if not exists (select 1 from baa_agreements where org_id = c.org_id) then raise exception 'BAA_REQUIRED'; end if;
  if not (coalesce((select value from engine_settings where key = 'uploads.accept_real') = 'true'::jsonb, false)
          or exists (select 1 from organizations where id = c.org_id and is_test)) then raise exception 'UPLOADS_CLOSED'; end if;
  if split_part(p_storage_path, '/', 1) <> c.org_id::text then raise exception 'BAD_PATH'; end if;
  if p_size_bytes is not null and p_size_bytes > 200 * 1024 * 1024 then raise exception 'TOO_LARGE'; end if;
  if p_report_type is not null and p_report_type not in ('835','837P') then raise exception 'BAD_TYPE'; end if;
  if exists (select 1 from connection_files where connection_id = c.id and remote_path = p_remote_path and remote_version = coalesce(p_remote_version, '')) then
    return null; end if;
  insert into files (org_id, uploaded_by, storage_path, original_name, detected_type, status, size_bytes, source, connection_id)
  values (c.org_id, null, p_storage_path, p_original_name, p_report_type, 'uploaded', p_size_bytes, c.type, c.id)
  returning id into v_id;
  insert into connection_files (connection_id, org_id, remote_path, remote_version, file_id)
  values (c.id, c.org_id, p_remote_path, coalesce(p_remote_version, ''), v_id);
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (null, c.org_id, 'connector_receive_file', 'files', v_id);
  return v_id;
end $$;

revoke all on function public.register_connector_file(uuid, text, text, text, bigint, text, text) from public, anon, authenticated;
grant execute on function public.register_connector_file(uuid, text, text, text, bigint, text, text) to service_role;
revoke all on function public.connection_request(text, text, jsonb), public.connection_disconnect(uuid), public.admin_connections() from public, anon;
grant execute on function public.connection_request(text, text, jsonb), public.connection_disconnect(uuid), public.admin_connections() to authenticated, service_role;

-- Nightly pull at 02:15 UTC through the existing app-job caller.
select cron.schedule('connectors-nightly', '15 2 * * *', $cron$ select public.call_app_job('connectors-nightly') $cron$);
