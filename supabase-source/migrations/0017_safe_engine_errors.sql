-- =====================================================================
-- 0017 PHI-safe engine errors (additive; does not edit old migrations)
-- Purpose: run_engine previously stored raw `sqlerrm` in engine_jobs.error,
-- which can include row values. It now stores only a fixed message plus a
-- safe code in a new engine_jobs.error_code column. SQLSTATE is used for
-- mapping (non-sensitive); the message text is discarded.
-- Behaviour kept: attempts counter, timestamps, failed stays failed, skipped
-- engines keep their fixed skip reason, findings are deleted before re-run.
--
-- Existing rows: NOT modified (no data changes). Rows written before this
-- migration may still hold raw text in engine_jobs.error. Optional, reviewed
-- cleanup for your team (run separately, after approval):
--   update public.engine_jobs set error = 'The check could not finish.', error_code = 'ENGINE_FAILED'
--    where status = 'failed' and error_code is null;
--
-- Rollback (manual): re-run the run_engine definition from 0008 (restores raw
-- sqlerrm behaviour - NOT recommended), then optionally
--   alter table public.engine_jobs drop column error_code;
-- =====================================================================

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
    get stacked diagnostics v_state = returned_sqlstate;   -- code only; message text is never read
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
