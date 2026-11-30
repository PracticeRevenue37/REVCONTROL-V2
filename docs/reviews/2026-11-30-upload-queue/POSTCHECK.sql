-- Read-only: checks definitions and privileges; never claims work or wakes a worker.
BEGIN TRANSACTION READ ONLY;
DO $$ DECLARE name text; r text; f regprocedure; definition text;
BEGIN
  IF (SELECT value FROM public.engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN
    RAISE EXCEPTION 'REAL_UPLOADS_NOT_OFF';
  END IF;
  FOREACH name IN ARRAY ARRAY['upload_background_ready()','claim_next_background_upload()',
    'upload_queue_payment_relinks(uuid)','upload_refresh_archive(uuid)','upload_wake_worker()',
    'claim_next_upload_file(uuid)','claim_upload_slot(uuid,uuid)'] LOOP
    f:=to_regprocedure('public.'||name);
    IF f IS NULL THEN RAISE EXCEPTION 'UPLOAD_QUEUE_FUNCTION_MISSING:%',name; END IF;
    FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'UPLOAD_QUEUE_BROWSER_EXECUTE:%:%',name,r; END IF;
    END LOOP;
    IF NOT has_function_privilege('service_role',f,'EXECUTE') THEN
      RAISE EXCEPTION 'UPLOAD_QUEUE_WORKER_EXECUTE_MISSING:%',name;
    END IF;
    IF (SELECT prosecdef AND 'search_path=public'=ANY(proconfig) FROM pg_proc WHERE oid=f) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'UPLOAD_QUEUE_FUNCTION_BOUNDARY_INVALID:%',name;
    END IF;
  END LOOP;
  f:=to_regprocedure('public.upload_queue_wake_trigger()');
  IF f IS NULL THEN RAISE EXCEPTION 'UPLOAD_QUEUE_TRIGGER_FUNCTION_MISSING'; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'UPLOAD_QUEUE_TRIGGER_BROWSER_EXECUTE'; END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.files'::regclass
    AND tgname='upload_queue_insert_wake' AND NOT tgisinternal AND tgenabled='O' AND tgfoid=f
    AND (tgtype::integer & 1)=0 AND tgnewtable='new_files') THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_WAKE_TRIGGER_MISSING';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.files'::regclass
    AND tgname='upload_queue_update_wake' AND NOT tgisinternal AND tgenabled='O' AND tgfoid=f
    AND (tgtype::integer & 1)=0 AND tgnewtable='new_files' AND tgoldtable='old_files') THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_UPDATE_STATEMENT_TRIGGER_MISSING';
  END IF;
  SELECT pg_get_functiondef('public.upload_fail_overdue()'::regprocedure) INTO definition;
  IF position('AND processing_started_at<=now()-interval ''10 minutes''' IN definition)=0
    OR position('created_at' IN definition)>0 THEN
    RAISE EXCEPTION 'UPLOAD_TIMEOUT_STILL_USES_UPLOAD_TIME';
  END IF;
  SELECT pg_get_functiondef('public.file_processing_guard()'::regprocedure) INTO definition;
  IF position('OLD.processing_started_at<=now()-interval ''10 minutes''' IN definition)=0
    OR position('NEW.status IN (''parsing'',''quarantined'')' IN definition)=0
    OR position('OLD.created_at' IN definition)>0 THEN
    RAISE EXCEPTION 'UPLOAD_COMPLETION_GUARD_STILL_USES_UPLOAD_TIME';
  END IF;
  SELECT pg_get_functiondef('public.quarantine_new_file()'::regprocedure) INTO definition;
  IF position('NEW.validation_status:=''quarantined''' IN definition)=0
    OR position('NEW.status:=''quarantined''' IN definition)>0 THEN
    RAISE EXCEPTION 'UPLOAD_WAITING_STATE_INVALID';
  END IF;
  SELECT pg_get_functiondef('public.claim_next_upload_file(uuid)'::regprocedure) INTO definition;
  IF position('AND p.status=''parsed''' IN definition)=0 OR position('f.deleted_at IS NULL' IN definition)=0 THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_PARENT_GATE_MISSING';
  END IF;
  IF position('coalesce(processing_started_at' IN definition)>0 THEN
    RAISE EXCEPTION 'UPLOAD_CLAIM_STILL_USES_UPLOAD_TIME';
  END IF;
  SELECT pg_get_functiondef('public.claim_next_background_upload()'::regprocedure) INTO definition;
  IF position('pg_try_advisory_xact_lock' IN definition)=0 OR position('public.claim_next_upload_file(v_org)' IN definition)=0 THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_CLAIM_GUARD_MISSING';
  END IF;
  IF position('>= 3' IN definition)=0 OR position('active.org_id=files.org_id' IN definition)=0 THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_THREE_PRACTICE_GUARD_MISSING';
  END IF;
  SELECT pg_get_functiondef('public.upload_queue_payment_relinks(uuid)'::regprocedure) INTO definition;
  IF position('detected_type IS NULL' IN definition)=0 OR position('''zip'',''837P'',''charge_detail''' IN definition)=0 THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_FINAL_CHARGE_GUARD_MISSING';
  END IF;
  SELECT pg_get_functiondef('public.audit_wake_worker()'::regprocedure) INTO definition;
  definition:=replace(definition,'IF public.upload_wake_worker() THEN RETURN true; END IF; ','');
  IF md5(definition)<>'1d5ce0fbac2ac36bca7504808a426942' THEN
    RAISE EXCEPTION 'EXISTING_AUDIT_WAKE_BEHAVIOR_CHANGED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.audit_log WHERE action='install_upload_background_queue'
    AND entity='files' AND row_hash IS NOT NULL AND previous_hash IS NOT NULL) THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_INSTALL_LOG_MISSING';
  END IF;
END $$;

SELECT 'queue_definition_and_privilege_checks_passed' AS result;
SELECT value AS uploads_accept_real FROM public.engine_settings WHERE key='uploads.accept_real';
SELECT count(*) FILTER (WHERE status='uploaded' AND error IS NULL) AS waiting_files,
  count(*) FILTER (WHERE parent_file_id IS NOT NULL AND status='uploaded' AND error IS NULL) AS waiting_zip_members,
  count(*) FILTER (WHERE status IN ('parsing','quarantined')) AS active_files,
  count(*) FILTER (WHERE status='uploaded' AND processing_started_at IS NOT NULL) AS waiting_with_processing_clock,
  count(*) FILTER (WHERE parent_file_id IS NOT NULL AND status='failed') AS failed_zip_members
FROM public.files WHERE deleted_at IS NULL;
COMMIT;
