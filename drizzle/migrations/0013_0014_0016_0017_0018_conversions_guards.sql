create table if not exists conversion_events (
  id bigserial primary key,
  org_id uuid not null references organizations(id) on delete cascade,
  event text not null check (event in ('lead_submitted','baa_signed','report_delivered','tier2_requested')),
  dedupe_key text unique not null,
  status text not null default 'pending' check (status in ('pending','sent','skipped','failed')),
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists conversion_events_pending_idx on conversion_events (status) where status in ('pending','failed');
alter table conversion_events enable row level security;
drop policy if exists conversion_events_read on conversion_events;
create policy conversion_events_read on conversion_events for select using (public.is_admin());
grant all on conversion_events to service_role;
grant usage, select on sequence conversion_events_id_seq to service_role;
create or replace function public.queue_conversion(p_org uuid, p_event text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_org is null or p_org in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002') then return; end if;
  insert into conversion_events (org_id, event, dedupe_key) values (p_org, p_event, p_event || ':' || p_org)
  on conflict (dedupe_key) do nothing;
end $$;
create or replace function public.conversion_payload(p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'event', c.event, 'event_time', extract(epoch from c.created_at)::bigint,
    'email', lower(trim(public.owner_email(c.org_id))), 'consent', coalesce(o.utm->>'ad_consent', 'no') = 'yes',
    'gclid', o.utm->>'gclid', 'fbclid', o.utm->>'fbclid', 'msclkid', o.utm->>'msclkid',
    'utm_source', o.utm->>'utm_source', 'utm_campaign', o.utm->>'utm_campaign', 'captured_at', o.utm->>'captured_at')
  from conversion_events c join organizations o on o.id = c.org_id where c.id = p_id
$$;
create or replace function public.conversion_on_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'practice_owner' then perform public.queue_conversion(new.org_id, 'lead_submitted'); end if;
  return new;
end $$;
drop trigger if exists profiles_conversion on profiles;
create trigger profiles_conversion after insert on profiles for each row execute function public.conversion_on_profile();
create or replace function public.conversion_on_baa() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.queue_conversion(new.org_id, 'baa_signed');
  return new;
end $$;
drop trigger if exists baa_conversion on baa_agreements;
create trigger baa_conversion after insert on baa_agreements for each row execute function public.conversion_on_baa();
create or replace function public.conversion_on_report() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.published_at is not null and (tg_op = 'INSERT' or old.published_at is null)
     and (select tier from audit_runs where id = new.run_id) = 1 then
    perform public.queue_conversion(new.org_id, 'report_delivered');
  end if;
  return new;
end $$;
drop trigger if exists reports_conversion on reports;
create trigger reports_conversion after insert or update of published_at on reports for each row execute function public.conversion_on_report();
create or replace function public.conversion_on_tier2() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tier = 2 and new.baseline_run_id is null then perform public.queue_conversion(new.org_id, 'tier2_requested'); end if;
  return new;
end $$;
drop trigger if exists runs_conversion on audit_runs;
create trigger runs_conversion after insert on audit_runs for each row execute function public.conversion_on_tier2();
revoke all on function public.queue_conversion(uuid, text) from public, anon, authenticated;
revoke all on function public.conversion_payload(bigint) from public, anon, authenticated;
grant execute on function public.conversion_payload(bigint) to service_role;

create unique index if not exists audit_runs_one_active_tier1
  on public.audit_runs (org_id)
  where tier = 1 and status in ('queued', 'running', 'scoring');
create index if not exists engine_jobs_run_idx on public.engine_jobs (run_id, engine);
create index if not exists files_org_status_type_idx on public.files (org_id, status, detected_type);
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.audit_runs;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.engine_jobs;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

alter table public.engine_jobs add column if not exists error_code text
  check (error_code is null or error_code ~ '^[A-Z][A-Z_]{2,40}$');
create or replace function public.run_engine(p_run uuid, p_engine text) returns void
language plpgsql security definer set search_path = public as $$
declare v_m jsonb; v_state text; v_code text;
begin
  update engine_jobs set status = 'running', started_at = now(), attempts = attempts + 1, error = null, error_code = null
   where run_id = p_run and engine = p_engine;
  begin
    delete from findings where run_id = p_run and engine = p_engine;
    execute format('select public.engine_%s($1)', p_engine) into v_m using p_run;
    update engine_jobs set status = case when v_m ? 'skipped' then 'skipped' else 'done' end,
           metrics = v_m, error = v_m->>'skipped', finished_at = now(),
           ref_versions = (select jsonb_object_agg(t, v) from (values
             ('ncci_ptp', (select max(version) from ref_ncci_ptp)), ('ncci_mue', (select max(version) from ref_ncci_mue)),
             ('mpfs', (select max(version) from ref_mpfs)), ('em_benchmarks', (select max(version) from ref_em_benchmarks)),
             ('icd10', (select max(version) from ref_icd10))) as rv(t, v))
     where run_id = p_run and engine = p_engine;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    v_code := case
      when v_state = '57014' then 'TIMEOUT'
      when v_state in ('42P01', '42883') then 'REFERENCE_DATA_MISSING'
      when left(v_state, 2) in ('22', '23') then 'VALIDATION_FAILED'
      else 'ENGINE_FAILED' end;
    update engine_jobs set status = 'failed', error_code = v_code, finished_at = now(),
           error = case v_code
             when 'TIMEOUT' then 'The step took too long and was stopped.'
             when 'REFERENCE_DATA_MISSING' then 'Required reference data is not loaded.'
             when 'VALIDATION_FAILED' then 'The request was not valid.'
             else 'The check could not finish.' end
     where run_id = p_run and engine = p_engine;
  end;
end $$;
revoke all on function public.run_engine(uuid, text) from public, anon, authenticated;
grant execute on function public.run_engine(uuid, text) to service_role;

create table if not exists public.report_publish_locks (
  run_id uuid primary key references public.audit_runs(id) on delete cascade,
  claimed_by uuid,
  claimed_at timestamptz not null default now()
);
revoke all on public.report_publish_locks from authenticated, anon;
grant all on public.report_publish_locks to service_role;
alter table public.report_publish_locks enable row level security;