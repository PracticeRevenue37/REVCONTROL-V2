create table if not exists public.engine_job_attempts (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.audit_runs(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  engine text not null,
  attempt integer not null,
  status text not null default 'running',
  error_code text,
  started_at timestamptz not null,
  finished_at timestamptz,
  duration_ms integer generated always as ((extract(epoch from (finished_at - started_at)) * 1000)::integer) stored,
  unique (run_id, engine, attempt)
);
revoke all on public.engine_job_attempts from anon, authenticated;
grant select on public.engine_job_attempts to authenticated;
grant all on public.engine_job_attempts to service_role;
alter table public.engine_job_attempts enable row level security;
create policy engine_job_attempts_read on public.engine_job_attempts for select to authenticated using (public.is_member(org_id));
create policy security_session_max on public.engine_job_attempts as restrictive for all to authenticated using (public.security_session_valid());

CREATE OR REPLACE FUNCTION public.run_engine(p_run uuid, p_engine text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_m jsonb; v_state text; v_code text; v_attempt uuid;
begin
  update engine_jobs set status = 'running', started_at = clock_timestamp(), attempts = attempts + 1, error = null, error_code = null
   where run_id = p_run and engine = p_engine;
  insert into engine_job_attempts (run_id, org_id, engine, attempt, started_at)
    select run_id, org_id, engine, attempts, started_at from engine_jobs where run_id = p_run and engine = p_engine
    on conflict (run_id, engine, attempt) do nothing returning id into v_attempt;
  begin
    delete from findings where run_id = p_run and engine = p_engine;
    execute format('select public.engine_%s($1)', p_engine) into v_m using p_run;
    update engine_jobs set status = case when v_m ? 'skipped' then 'skipped' else 'done' end,
           metrics = v_m, error = v_m->>'skipped', finished_at = clock_timestamp(),
           ref_versions = (select jsonb_object_agg(t, v) from (values
             ('ncci_ptp', (select max(version) from ref_ncci_ptp)), ('ncci_mue', (select max(version) from ref_ncci_mue)),
             ('mpfs', (select max(version) from ref_mpfs)), ('em_benchmarks', (select max(version) from ref_em_benchmarks)),
             ('icd10', (select max(version) from ref_icd10))) as rv(t, v))
     where run_id = p_run and engine = p_engine;
    update engine_job_attempts a set status = j.status, finished_at = j.finished_at
      from engine_jobs j where a.id = v_attempt and j.run_id = p_run and j.engine = p_engine;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    v_code := case
      when v_state = '57014' then 'TIMEOUT'
      when v_state in ('42P01', '42883') then 'REFERENCE_DATA_MISSING'
      when left(v_state, 2) in ('22', '23') then 'VALIDATION_FAILED'
      else 'ENGINE_FAILED' end;
    update engine_jobs set status = 'failed', error_code = v_code, finished_at = clock_timestamp(),
           error = case v_code
             when 'TIMEOUT' then 'The step took too long and was stopped.'
             when 'REFERENCE_DATA_MISSING' then 'Required reference data is not loaded.'
             when 'VALIDATION_FAILED' then 'The request was not valid.'
             else 'The check could not finish.' end
     where run_id = p_run and engine = p_engine;
    update engine_job_attempts set status = 'failed', error_code = v_code, finished_at = clock_timestamp() where id = v_attempt;
  end;
end $function$;