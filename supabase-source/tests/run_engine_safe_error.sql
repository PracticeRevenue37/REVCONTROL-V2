-- STAGING ONLY. Synthetic data. Everything is rolled back at the end.
-- psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase-source/tests/run_engine_safe_error.sql
begin;
do $$
declare v_org uuid := gen_random_uuid(); v_run uuid := gen_random_uuid(); j record;
begin
  insert into organizations (id, name) values (v_org, 'SYNTHETIC TEST ORG');
  insert into audit_runs (id, org_id, tier, status) values (v_run, v_org, 1, 'running');
  -- engine 'zz_patient_doe_123' does not exist -> raw sqlerrm would contain that name
  insert into engine_jobs (run_id, org_id, engine) values (v_run, v_org, 'zz_patient_doe_123');
  perform public.run_engine(v_run, 'zz_patient_doe_123');
  select * into j from engine_jobs where run_id = v_run;
  if j.status <> 'failed' then raise exception 'FAIL: job not failed'; end if;
  if j.attempts <> 1 then raise exception 'FAIL: attempts not counted'; end if;
  if j.error ilike '%zz_patient%' or j.error ilike '%engine_%' or j.error ilike '%function%' then
    raise exception 'FAIL: raw error text stored';
  end if;
  if j.error_code !~ '^[A-Z][A-Z_]{2,40}$' then raise exception 'FAIL: bad error_code'; end if;
  raise notice 'PASS run_engine stores only safe code % / %', j.error_code, j.error;
end $$;
rollback;
