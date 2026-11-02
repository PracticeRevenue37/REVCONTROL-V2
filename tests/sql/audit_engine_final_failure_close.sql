-- Rolled-back check for migration 0096 on the Test practice golden run (nothing is kept).
-- Expect: first=retry, second=failed, engine_job=failed/ENGINE_TIMEOUT, run=failed/modifiers timeout,
-- would_requeue=0 (missing-queue recovery no longer restarts it), alerts_claimed=2.
DO $$
DECLARE v_run uuid := '4ad15d8a-fe7d-4a18-bf81-c22f36f96203'; v_row uuid; r1 text; r2 text; res jsonb;
BEGIN
  SELECT id INTO v_row FROM audit_job_runs WHERE run_id=v_run AND engine='modifiers';
  UPDATE audit_runs SET status='running' WHERE id=v_run;
  UPDATE engine_jobs SET status='queued', error_code=null, error=null, finished_at=null WHERE run_id=v_run AND engine='modifiers';
  UPDATE audit_job_runs SET status='running', attempts=1, msg_id=null, started_at=now()-interval '7 minutes' WHERE id=v_row;
  r1 := public.audit_job_finish(v_row, 'failed', 'ENGINE_TIMEOUT', null);
  UPDATE audit_job_runs SET status='running', attempts=2, msg_id=null, started_at=now()-interval '7 minutes' WHERE id=v_row;
  r2 := public.audit_job_finish(v_row, 'failed', 'ENGINE_TIMEOUT', null);
  SELECT jsonb_build_object('first', r1, 'second', r2,
    'engine_job', (SELECT status||'/'||error_code FROM engine_jobs WHERE run_id=v_run AND engine='modifiers'),
    'run', (SELECT status||'/'||(totals->>'failure_reason') FROM audit_runs WHERE id=v_run),
    'would_requeue', (SELECT count(*) FROM audit_missing_queue_runs(NULL) WHERE run_id=v_run),
    'alerts_claimed', (SELECT count(*) FROM ops_alert_state WHERE kind LIKE 'audit_engine_slow:'||v_run::text||'%')) INTO res;
  RAISE EXCEPTION 'TEST_RESULT %', res;
END $$;
