-- PROPOSED (not applied). Safe admin file removal, Phase 1.
-- Removes an uploaded file and everything derived from it ONLY when its data is exclusive.
-- Does not change audit engine SQL, rule checks, audit math, existing RLS, ingestion or delete_file.

insert into public.feature_flags (flag, enabled, rollout_percent) values ('admin_file_removal', false, 0) on conflict (flag) do nothing;

create table public.file_deletion_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  file_id uuid not null,                       -- no FK: the file row is removed by the job
  file_fingerprint text not null,              -- content SHA-256 (never the file name or contents)
  requested_by uuid not null,
  reason text not null check (reason in ('practice_request','wrong_practice','duplicate','other')),
  note text check (note is null or length(note) <= 200),
  preview_signature text not null,
  counts jsonb not null default '{}'::jsonb,   -- numbers only
  status text not null default 'queued'
    check (status in ('queued','storage_pending','completed','blocked')),
  error_code text,
  storage_objects jsonb not null default '[]'::jsonb, -- [{bucket, path, done}] manifest for cleanup after commit
  storage_attempts integer not null default 0,
  storage_next_at timestamptz,
  created_at timestamptz not null default now(),
  records_removed_at timestamptz,
  completed_at timestamptz
);
create unique index file_deletion_jobs_one_active on public.file_deletion_jobs(file_id) where status in ('queued','storage_pending');
create index file_deletion_jobs_org on public.file_deletion_jobs(org_id, created_at desc);

grant select on public.file_deletion_jobs to authenticated;
grant all on public.file_deletion_jobs to service_role;
alter table public.file_deletion_jobs enable row level security;
-- Deny by default: practice users, coders and sales get no policy. Writes only through the functions below.
create policy file_deletion_jobs_admin_read on public.file_deletion_jobs for select to authenticated
  using (public.security_session_valid() and public.is_admin());

-- Internal: scope, overlap and counts for one file. Not callable by app users.
create or replace function public._file_removal_inspect(p_file uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare f files; v_files uuid[]; v_claims uuid[]; v_lines uuid[]; v_den uuid[]; v_enc uuid[]; v_find uuid[];
  v_overlap boolean; v_counts jsonb; v_runs uuid[];
begin
  select * into f from files where id = p_file;
  if f.id is null then return null; end if;
  select array_agg(id) into v_files from files where id = p_file or parent_file_id = p_file;
  select coalesce(array_agg(id), '{}') into v_claims from claims where source_file_id = any(v_files);
  select coalesce(array_agg(id), '{}') into v_lines from claim_lines where claim_id = any(v_claims);
  select coalesce(array_agg(id), '{}') into v_den from denials where source_file_id = any(v_files) or claim_line_id = any(v_lines);
  select coalesce(array_agg(distinct id), '{}') into v_enc from sample_encounters
   where claim_id = any(v_claims) or id in (select sample_encounter_id from chart_notes where file_id = any(v_files));
  select coalesce(array_agg(id), '{}') into v_find from findings where claim_line_id = any(v_lines) or sample_encounter_id = any(v_enc);
  select coalesce(array_agg(distinct run_id), '{}') into v_runs from findings where id = any(v_find);

  v_overlap :=
    -- fail closed: still being read, or no fingerprint
    f.status in ('waiting','busy') or f.content_sha256 is null
    -- ingestion recorded a source overlap on this file, or another retained file names this one
    or jsonb_array_length(coalesce(f.error->'source_overlap', '[]'::jsonb)) > 0
    or exists (select 1 from files o, jsonb_array_elements(coalesce(o.error->'source_overlap','[]'::jsonb)) e
                where o.org_id = f.org_id and o.id <> all(v_files)
                  and (e->>'other' = f.original_name or e->>'chosen' = f.original_name))
    -- another retained claim with the same claim number and date of service
    or exists (select 1 from claims c join claims mine on mine.id = any(v_claims)
                where c.org_id = f.org_id and c.id <> all(v_claims)
                  and c.claim_number = mine.claim_number and c.dos is not distinct from mine.dos)
    -- payments from another file on this file's lines, or this file's payments on retained lines
    or exists (select 1 from remits r where r.claim_line_id = any(v_lines) and (r.source_file_id is null or r.source_file_id <> all(v_files)))
    or exists (select 1 from remits r where r.source_file_id = any(v_files) and (r.claim_line_id is null or r.claim_line_id <> all(v_lines)))
    -- denials from another file on this file's lines, or this file's denials on retained lines
    or exists (select 1 from denials d where d.claim_line_id = any(v_lines) and (d.source_file_id is null or d.source_file_id <> all(v_files)))
    or exists (select 1 from denials d where d.source_file_id = any(v_files) and (d.claim_line_id is null or d.claim_line_id <> all(v_lines)))
    -- Tier 2 notes in this file for visits whose claims come from another file
    or exists (select 1 from chart_notes n join sample_encounters s on s.id = n.sample_encounter_id
                where n.file_id = any(v_files) and s.claim_id <> all(v_claims));

  v_counts := jsonb_build_object(
    'claims', cardinality(v_claims),
    'claim_lines', cardinality(v_lines),
    'payments', (select count(*) from remits where source_file_id = any(v_files)),
    'denials', cardinality(v_den),
    'findings', cardinality(v_find),
    'recovery_items', (select count(*) from recovery_ledger where finding_id = any(v_find) or claim_line_id = any(v_lines)),
    'chart_reviews', cardinality(v_enc),
    'appeals', (select count(*) from appeals where denial_id = any(v_den)),
    'linked_reports', (select count(*) from reports where run_id = any(v_runs) and published_at is not null and superseded_at is null),
    'other_rows', (select count(*) from ar_snapshots where source_file_id = any(v_files))
                + (select count(*) from fee_schedules where source_file_id = any(v_files))
                + (select count(*) from staff_roster where source_file_id = any(v_files))
                + (select count(*) from cpt_frequency where source_file_id = any(v_files)));

  return jsonb_build_object('org_id', f.org_id, 'overlap', v_overlap, 'counts', v_counts,
    'files', to_jsonb(v_files), 'claims', to_jsonb(v_claims), 'lines', to_jsonb(v_lines), 'denials', to_jsonb(v_den),
    'encounters', to_jsonb(v_enc), 'findings', to_jsonb(v_find), 'runs', to_jsonb(v_runs),
    'signature', encode(sha256(convert_to(f.id::text || '|' || f.content_sha256 || '|' || f.status || '|' || v_counts::text, 'UTF8')), 'hex'));
end $$;
revoke all on function public._file_removal_inspect(uuid) from public, anon, authenticated;

create or replace function public._file_removal_guard() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.security_session_valid() or not public.is_admin() then raise exception 'Only admins can remove files.' using errcode = '42501'; end if;
  if not public.feature_enabled('admin_file_removal') then raise exception 'File removal is switched off.' using errcode = 'P0409'; end if;
end $$;
revoke all on function public._file_removal_guard() from public, anon, authenticated;

-- Preview: no patient data. A blocked attempt returns {blocked} so the log entry is kept.
create or replace function public.admin_file_removal_preview(p_file uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f files; v jsonb;
begin
  perform public._file_removal_guard();
  select * into f from files where id = p_file;
  if f.id is null then raise exception 'File not found.' using errcode = 'P0409'; end if;
  v := public._file_removal_inspect(p_file);
  if (v->>'overlap')::boolean then
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'file_removal_blocked:shared_data', 'files', p_file);
    return jsonb_build_object('blocked', true, 'message', 'This file shares data with other files. Removal needs engineering review.');
  end if;
  return jsonb_build_object('blocked', false, 'file_name', f.original_name, 'uploaded_at', f.created_at,
    'fingerprint', f.content_sha256, 'counts', v->'counts', 'signature', v->>'signature');
end $$;

create or replace function public.admin_file_removal_request(p_file uuid, p_signature text, p_typed_name text, p_reason text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f files; v jsonb; v_note text := nullif(trim(coalesce(p_note, '')), ''); v_job uuid;
begin
  perform public.security_require_step_up();
  perform public._file_removal_guard();
  select * into f from files where id = p_file for update;
  if f.id is null then raise exception 'File not found.' using errcode = 'P0409'; end if;
  if p_typed_name is distinct from f.original_name then raise exception 'The file name you typed does not match. Type it exactly as shown.' using errcode = 'P0409'; end if;
  if p_reason not in ('practice_request','wrong_practice','duplicate','other') then raise exception 'Choose a reason from the list.' using errcode = 'P0409'; end if;
  if p_reason = 'other' and v_note is null then raise exception 'Add a short note for "Other".' using errcode = 'P0409'; end if;
  if v_note is not null and (length(v_note) > 200 or v_note ~ '\d{5,}' or v_note ~ '@' or v_note ~* '\m(dob|mrn|ssn|patient)\M') then
    raise exception 'Keep the note short and business-only: no names of patients, numbers, dates of birth or email addresses.' using errcode = 'P0409';
  end if;
  v := public._file_removal_inspect(p_file);
  if (v->>'overlap')::boolean then
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'file_removal_blocked:shared_data', 'files', p_file);
    return jsonb_build_object('blocked', true, 'message', 'This file shares data with other files. Removal needs engineering review.');
  end if;
  if p_signature is distinct from v->>'signature' then raise exception 'This preview is out of date. Open the preview again.' using errcode = 'P0409'; end if;
  if exists (select 1 from file_deletion_jobs where file_id = p_file and status in ('queued','storage_pending')) then
    raise exception 'Removal of this file is already in progress.' using errcode = 'P0409';
  end if;
  insert into file_deletion_jobs (org_id, file_id, file_fingerprint, requested_by, reason, note, preview_signature, counts)
  values (f.org_id, p_file, f.content_sha256, auth.uid(), p_reason, v_note, p_signature, v->'counts') returning id into v_job;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'file_removal_queued:' || p_reason, 'file_deletion_jobs', v_job);
  return jsonb_build_object('blocked', false, 'job_id', v_job);
end $$;

-- Worker (service role only): one job in one transaction. Rechecks tenant, authorization and overlap.
create or replace function public.file_removal_execute(p_job uuid)
returns text language plpgsql security definer set search_path = public as $$
declare j file_deletion_jobs; f files; v jsonb; v_files uuid[]; v_claims uuid[]; v_lines uuid[]; v_den uuid[]; v_enc uuid[]; v_find uuid[]; v_runs uuid[];
  v_manifest jsonb; v_code text;
begin
  select * into j from file_deletion_jobs where id = p_job and status = 'queued' for update skip locked;
  if j.id is null then return 'skipped'; end if;
  select * into f from files where id = j.file_id for update;
  v := case when f.id is null then null else public._file_removal_inspect(f.id) end;
  v_code := case
    when f.id is null or f.org_id <> j.org_id then 'FILE_CHANGED'
    when f.content_sha256 is distinct from j.file_fingerprint then 'FILE_CHANGED'
    when not exists (select 1 from profiles where id = j.requested_by and role = 'admin') then 'NOT_AUTHORIZED'
    when not exists (select 1 from feature_flags where flag = 'admin_file_removal' and enabled) then 'SWITCHED_OFF'
    when (v->>'overlap')::boolean then 'SHARED_DATA'
    when v->>'signature' is distinct from j.preview_signature then 'STALE_PREVIEW'
  end;
  if v_code is not null then
    update file_deletion_jobs set status = 'blocked', error_code = v_code where id = j.id;
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (j.requested_by, j.org_id, 'file_removal_blocked:' || lower(v_code), 'file_deletion_jobs', j.id);
    return 'blocked';
  end if;
  select array(select jsonb_array_elements_text(v->'files')::uuid) into v_files;
  select array(select jsonb_array_elements_text(v->'claims')::uuid) into v_claims;
  select array(select jsonb_array_elements_text(v->'lines')::uuid) into v_lines;
  select array(select jsonb_array_elements_text(v->'denials')::uuid) into v_den;
  select array(select jsonb_array_elements_text(v->'encounters')::uuid) into v_enc;
  select array(select jsonb_array_elements_text(v->'findings')::uuid) into v_find;
  select array(select jsonb_array_elements_text(v->'runs')::uuid) into v_runs;

  select coalesce(jsonb_agg(jsonb_build_object('bucket', 'uploads', 'path', storage_path, 'done', false)), '[]')
    into v_manifest from files where id = any(v_files) and storage_path is not null;

  -- Linked finished reports: keep numeric aggregate totals only, never rebuilt.
  with r as (select id, pdf_path from reports where run_id = any(v_runs) and published_at is not null and superseded_at is null for update)
  select v_manifest || coalesce(jsonb_agg(jsonb_build_object('bucket', 'reports', 'path', pdf_path, 'done', false)) filter (where pdf_path is not null), '[]')
    into v_manifest from r;
  update reports set superseded_at = now(), unpublished_at = coalesce(unpublished_at, now()), pdf_path = null,
         change_note = 'Superseded — source file removed',
         payload = jsonb_build_object('superseded', 'source_file_removed', 'totals',
           (select coalesce(jsonb_object_agg(k, val), '{}') from jsonb_each(coalesce(payload->'totals', payload)) t(k, val) where jsonb_typeof(val) = 'number'))
   where run_id = any(v_runs) and published_at is not null and superseded_at is null;
  delete from enterprise_pdf_links where report_id in (select id from reports where run_id = any(v_runs) and change_note = 'Superseded — source file removed');

  delete from recovery_ledger where finding_id = any(v_find) or claim_line_id = any(v_lines);
  delete from action_items where finding_id = any(v_find);
  delete from findings where id = any(v_find);
  delete from appeals where denial_id = any(v_den);
  delete from denials where id = any(v_den);
  delete from remits where source_file_id = any(v_files);
  delete from ai_reviews where sample_encounter_id = any(v_enc);
  delete from chart_notes where sample_encounter_id = any(v_enc) or file_id = any(v_files);
  delete from sample_encounters where id = any(v_enc);
  delete from ar_snapshots where source_file_id = any(v_files);
  delete from fee_schedules where source_file_id = any(v_files);
  delete from staff_roster where source_file_id = any(v_files);
  delete from cpt_frequency where source_file_id = any(v_files);
  delete from claims where id = any(v_claims);          -- claim lines cascade
  delete from files where id = any(v_files);

  update file_deletion_jobs set status = case when jsonb_array_length(v_manifest) = 0 then 'completed' else 'storage_pending' end,
         storage_objects = v_manifest, storage_next_at = now(), records_removed_at = now(),
         completed_at = case when jsonb_array_length(v_manifest) = 0 then now() end
   where id = j.id;
  -- Hash-chained log: who, when, fingerprint, counts, reason. Never the file name, contents or patient data.
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (j.requested_by, j.org_id,
    left('file_removed reason=' || j.reason || ' fp=' || j.file_fingerprint || ' counts=' || j.counts::text, 900), 'file_deletion_jobs', j.id);
  return 'removed';
end $$;
revoke all on function public.file_removal_execute(uuid) from public, anon, authenticated;
grant execute on function public.file_removal_execute(uuid) to service_role;

-- Worker (service role only): record storage cleanup progress; never repeats the database removal.
create or replace function public.file_removal_storage_result(p_job uuid, p_done_paths text[])
returns text language plpgsql security definer set search_path = public as $$
declare j file_deletion_jobs; v_left integer;
begin
  select * into j from file_deletion_jobs where id = p_job and status = 'storage_pending' for update;
  if j.id is null then return 'skipped'; end if;
  update file_deletion_jobs set
    storage_objects = (select jsonb_agg(o || jsonb_build_object('done', (o->>'done')::boolean or o->>'path' = any(p_done_paths))) from jsonb_array_elements(storage_objects) o),
    storage_attempts = storage_attempts + 1
   where id = j.id returning * into j;
  select count(*) into v_left from jsonb_array_elements(j.storage_objects) o where not (o->>'done')::boolean;
  if v_left = 0 then
    update file_deletion_jobs set status = 'completed', completed_at = now(), storage_next_at = null where id = j.id;
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (j.requested_by, j.org_id, 'file_removal_storage_completed', 'file_deletion_jobs', j.id);
    return 'completed';
  end if;
  update file_deletion_jobs set storage_next_at = now() + make_interval(mins => least(60, power(2, least(j.storage_attempts, 6))::int)) where id = j.id;
  return 'pending';
end $$;
revoke all on function public.file_removal_storage_result(uuid, text[]) from public, anon, authenticated;
grant execute on function public.file_removal_storage_result(uuid, text[]) to service_role;

-- Receipt data (counts and dates only), after storage cleanup. Each download is logged.
create or replace function public.admin_file_removal_receipt(p_job uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare j file_deletion_jobs;
begin
  perform public._file_removal_guard();
  select * into j from file_deletion_jobs where id = p_job;
  if j.id is null then raise exception 'Removal not found.' using errcode = 'P0409'; end if;
  if j.status <> 'completed' then raise exception 'The receipt is available once storage cleanup has finished.' using errcode = 'P0409'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), j.org_id, 'file_removal_receipt_downloaded', 'file_deletion_jobs', j.id);
  return jsonb_build_object('receipt_id', j.id, 'removed_at', j.records_removed_at, 'completed_at', j.completed_at, 'counts', j.counts);
end $$;

revoke all on function public.admin_file_removal_preview(uuid) from public, anon;
revoke all on function public.admin_file_removal_request(uuid, text, text, text, text) from public, anon;
revoke all on function public.admin_file_removal_receipt(uuid) from public, anon;
grant execute on function public.admin_file_removal_preview(uuid) to authenticated;
grant execute on function public.admin_file_removal_request(uuid, text, text, text, text) to authenticated;
grant execute on function public.admin_file_removal_receipt(uuid) to authenticated;
