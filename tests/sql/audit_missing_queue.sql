-- Authorized synthetic Test Summit fixtures; nested exception undoes every write.
DO $$ DECLARE o uuid:='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; r uuid; n integer; BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=o AND is_test) THEN RAISE EXCEPTION 'TEST_REQUIRED'; END IF;
 BEGIN
 INSERT INTO public.audit_runs(org_id,tier,status,period_start,period_end,created_at)
 VALUES(o,1,'queued','2025-10-01','2026-09-15',now()-interval '15 minutes') RETURNING id INTO r;
 INSERT INTO public.engine_jobs(run_id,org_id,engine,status) VALUES(r,o,'ar','queued');
 IF EXISTS(SELECT 1 FROM public.audit_missing_queue_runs(o) m WHERE m.run_id=r) THEN RAISE EXCEPTION 'EXACT_15_MINUTES_MUST_NOT_RECOVER'; END IF;
 UPDATE public.audit_runs SET created_at=now()-interval '16 minutes' WHERE id=r;
 IF NOT EXISTS(SELECT 1 FROM public.audit_missing_queue_runs(o) m WHERE m.run_id=r AND waiting_engines=1) THEN RAISE EXCEPTION 'OVER_15_MISSING_NOT_DETECTED'; END IF;
 n:=public.audit_recover_missing_queue(o);
 IF n<>1 OR NOT EXISTS(SELECT 1 FROM public.audit_job_runs j JOIN pgmq.q_audit_jobs q ON q.message->>'row_id'=j.id::text WHERE j.run_id=r AND j.engine='_prepare') THEN RAISE EXCEPTION 'NORMAL_PREPARE_NOT_QUEUED'; END IF;
 IF public.audit_recover_missing_queue(o)<>0 THEN RAISE EXCEPTION 'DUPLICATE_RECOVERY'; END IF;
 IF EXISTS(SELECT 1 FROM public.audit_missing_queue_runs(o) m WHERE m.run_id=r) THEN RAISE EXCEPTION 'ACTIVE_PREPARE_MUST_NOT_RECOVER'; END IF;
 RAISE EXCEPTION 'QUEUE_TEST_ROLLBACK_PASS';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'QUEUE_TEST_ROLLBACK_PASS' THEN RAISE; END IF; END;
END $$;