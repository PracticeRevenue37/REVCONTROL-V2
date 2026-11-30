# Revised upload queue — review only

Three practice slots globally; one active file per practice. Background ZIP members insert together, statement triggers send one wake per scheduling pass, and the final pending charge completion requeues payments once. The ten-minute deadline starts at `processing_started_at`; upload and queue waiting time never count. Re-queued payment files have a NULL processing start and cannot expire while waiting.

Registration keeps files `uploaded` with content validation quarantined until claimed. Both the timeout and late-completion guard avoid the old `created_at` fallback. Baseline guards and exact undo cover every replaced function. Existing limits, RLS and audit math remain unchanged.

Database activation is deferred to a separately approved coordinated release of matching worker code. Real uploads remain OFF; no application or publication is authorized now.

Full Vitest: 206 files, 1,457 passed, 14 skipped, zero failed. Current focused timeout/undo regressions: 10 passed. Two-line 835 replay retained two payments/$80 and one denial/$100 across 100 reads. Timings use mocked storage/database, not hosted throughput. Isolated PostgreSQL acceptance stopped before initialization because the sandbox lacked a non-root service account.

## Apply

```sql
-- PROPOSAL ONLY: do not apply before backup + explicit approval and worker deployment verification.
-- No new tables, RLS, upload switch, limits, audit engines or financial calculations.
-- Standalone review script; migration execution must omit BEGIN/COMMIT when the tool wraps the transaction.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$ BEGIN
  IF (SELECT value FROM public.engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN
    RAISE EXCEPTION 'REAL_UPLOADS_MUST_REMAIN_OFF';
  END IF;
  IF EXISTS (SELECT 1 FROM public.files WHERE status IN ('parsing','quarantined')) THEN
    RAISE EXCEPTION 'WAIT_FOR_ACTIVE_UPLOADS_TO_FINISH';
  END IF;
  IF md5(pg_get_functiondef('public.claim_next_upload_file(uuid)'::regprocedure)) <> 'f57905e91b687bf60ef348ad56211b2d'
    OR md5(pg_get_functiondef('public.claim_upload_slot(uuid,uuid)'::regprocedure)) <> 'afcaa4da025e57cd31868913ae672477'
    OR md5(pg_get_functiondef('public.upload_fail_overdue()'::regprocedure)) <> '6c5a573d34efd022fb3d2a5e2130f1df'
    OR md5(pg_get_functiondef('public.file_processing_guard()'::regprocedure)) <> '167a1e1eb910e9c2453a3290ce32f3e1'
    OR md5(pg_get_functiondef('public.quarantine_new_file()'::regprocedure)) <> 'a4bab6d1b6caae9a2ec9dbaffdc4489c'
    OR md5(pg_get_functiondef('public.audit_wake_worker()'::regprocedure)) <> '1d5ce0fbac2ac36bca7504808a426942' THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_BASELINE_CHANGED_REVIEW_REQUIRED';
  END IF;
END $$;

-- Waiting is not processing: registration stays uploaded while content validation remains quarantined.
CREATE OR REPLACE FUNCTION public.quarantine_new_file() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN NEW.validation_status:='quarantined'; IF NEW.size_bytes>52428800 THEN RAISE EXCEPTION 'File size limit exceeded'; END IF; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.file_processing_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.error->>'code'='UPLOAD_TIMEOUT' THEN
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.error IS DISTINCT FROM OLD.error THEN
      RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE='55000';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP='UPDATE' AND OLD.status IN ('parsing','quarantined')
    AND OLD.processing_started_at<=now()-interval '10 minutes' AND NEW.status<>'failed' THEN
    RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE='55000';
  END IF;
  IF NEW.status IN ('parsing','quarantined') AND (TG_OP='INSERT' OR OLD.status NOT IN ('parsing','quarantined')) THEN
    NEW.processing_started_at:=now();
    NEW.processing_attempt_id:=gen_random_uuid();
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.upload_fail_overdue() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
  WITH expired AS (
    UPDATE public.files SET status='failed',
      error=jsonb_build_object('code','UPLOAD_TIMEOUT','message','Failed — please upload again','reason','Processing exceeded 10 minutes.')
    WHERE status IN ('parsing','quarantined')
      AND processing_started_at<=now()-interval '10 minutes'
    RETURNING id,org_id
  ), logged AS (
    INSERT INTO public.audit_log(org_id,action,entity,entity_id)
    SELECT org_id,'upload_processing_timeout','files',id FROM expired
    RETURNING id
  ) SELECT count(*) INTO n FROM logged;
  RETURN n;
END $$;

CREATE FUNCTION public.upload_background_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT true $$;

CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('upload-background-worker',0));
  PERFORM public.upload_fail_overdue();
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN NULL; END IF;
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND status IN ('parsing','quarantined')) THEN RETURN NULL; END IF;
  SELECT f.id INTO v_id FROM files f WHERE f.org_id=p_org AND f.status='uploaded'
    AND f.error IS NULL AND f.deleted_at IS NULL
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'))
    ORDER BY CASE WHEN f.detected_type IN ('835','payment_detail','denial_report') THEN 2
      WHEN f.detected_type IN ('837P','charge_detail') THEN 1 ELSE 0 END,
      f.created_at,f.id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status='quarantined',validation_status='quarantined',processing_started_at=now() WHERE id=v_id; END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.claim_upload_slot(p_org uuid,p_file uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('upload-background-worker',0));
  PERFORM public.upload_fail_overdue();
  IF EXISTS (SELECT 1 FROM files WHERE id=p_file AND org_id=p_org AND status IN ('parsing','quarantined')) THEN RETURN true; END IF;
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN false; END IF;
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND id<>p_file AND status IN ('parsing','quarantined')) THEN RETURN false; END IF;
  UPDATE files SET status='quarantined',validation_status='quarantined',processing_started_at=now()
    WHERE id=p_file AND org_id=p_org;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.claim_next_background_upload() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_org uuid; v_file uuid;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('upload-background-worker',0)) THEN RETURN NULL; END IF;
  PERFORM public.upload_fail_overdue();
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN NULL; END IF;
  FOR v_org IN SELECT org_id FROM files WHERE status='uploaded' AND error IS NULL AND deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM files active WHERE active.org_id=files.org_id
      AND active.status IN ('parsing','quarantined'))
    GROUP BY org_id ORDER BY min(created_at) LOOP
    v_file:=public.claim_next_upload_file(v_org);
    IF v_file IS NOT NULL THEN RETURN v_file; END IF;
  END LOOP;
  RETURN NULL;
END $$;

CREATE FUNCTION public.upload_queue_payment_relinks(p_org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND deleted_at IS NULL
    AND status IN ('uploaded','parsing','quarantined')
    AND (detected_type IS NULL OR detected_type IN ('zip','837P','charge_detail'))) THEN RETURN; END IF;
  UPDATE files SET status='uploaded',error=NULL,processing_started_at=NULL WHERE org_id=p_org AND deleted_at IS NULL
    AND detected_type IN ('835','payment_detail','denial_report')
    AND (status='parsed' OR (status='uploaded' AND error->>'message'=
      'Waiting for the charge detail / 837P file. This file will be read automatically after it.'));
END $$;

CREATE FUNCTION public.upload_refresh_archive(p_file uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE parent uuid;
BEGIN
  SELECT parent_file_id INTO parent FROM files WHERE id=p_file;
  IF parent IS NULL THEN RETURN; END IF;
  UPDATE files p SET row_count=(SELECT coalesce(sum(row_count),0) FROM files WHERE parent_file_id=parent),
    error=jsonb_set(p.error,'{members}',coalesce((
      SELECT jsonb_agg(CASE WHEN c.id IS NULL THEN m ELSE
        m||jsonb_build_object('status',c.status,'rows',coalesce(c.row_count,0)) END ORDER BY ordinal)
      FROM jsonb_array_elements(p.error->'members') WITH ORDINALITY AS entries(m,ordinal)
      LEFT JOIN files c ON c.parent_file_id=parent AND c.id::text=m->>'file_id'
    ),'[]'::jsonb)) WHERE p.id=parent AND p.status='parsed';
END $$;

CREATE FUNCTION public.upload_wake_worker() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE available integer; runnable integer;
BEGIN
  SELECT greatest(0,3-count(*)) INTO available FROM files WHERE status IN ('parsing','quarantined');
  IF available=0 THEN RETURN false; END IF;
  SELECT count(DISTINCT f.org_id) INTO runnable FROM files f
    WHERE f.status='uploaded' AND f.error IS NULL AND f.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM files active WHERE active.org_id=f.org_id AND active.status IN ('parsing','quarantined'))
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'));
  IF runnable=0 THEN RETURN false; END IF;
  PERFORM public.call_app_job('audit-worker');
  RETURN true;
END $$;

CREATE FUNCTION public.upload_queue_wake_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_org uuid;
BEGIN
  IF TG_OP='INSERT' THEN
    IF EXISTS (SELECT 1 FROM new_files f WHERE f.status='uploaded' AND f.error IS NULL
      AND f.deleted_at IS NULL AND (f.parent_file_id IS NULL OR EXISTS
        (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'))) THEN
      PERFORM public.upload_wake_worker();
    END IF;
  ELSE
    FOR v_org IN SELECT DISTINCT n.org_id FROM new_files n JOIN old_files o USING(id)
      WHERE n.status IS DISTINCT FROM o.status AND n.status IN ('parsed','failed')
        AND n.detected_type IN ('837P','charge_detail') LOOP
      PERFORM public.upload_queue_payment_relinks(v_org);
    END LOOP;
    IF EXISTS (SELECT 1 FROM new_files n JOIN old_files o USING(id)
      WHERE n.status IS DISTINCT FROM o.status AND n.status IN ('uploaded','quarantined','parsed','failed','needs_mapping')) THEN
      PERFORM public.upload_wake_worker();
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER upload_queue_insert_wake AFTER INSERT ON public.files
REFERENCING NEW TABLE AS new_files
FOR EACH STATEMENT EXECUTE FUNCTION public.upload_queue_wake_trigger();
CREATE TRIGGER upload_queue_update_wake AFTER UPDATE ON public.files
REFERENCING OLD TABLE AS old_files NEW TABLE AS new_files
FOR EACH STATEMENT EXECUTE FUNCTION public.upload_queue_wake_trigger();

-- Extend the existing minute reconciliation without changing its audit/reference/Tier 2 conditions.
DO $$ DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.audit_wake_worker()'::regprocedure) INTO definition;
  IF position('IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs' IN definition)=0 THEN
    RAISE EXCEPTION 'UPLOAD_WAKE_BASELINE_CHANGED';
  END IF;
  definition:=replace(definition,'IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs',
    'IF public.upload_wake_worker() THEN RETURN true; END IF; IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs');
  EXECUTE definition;
END $$;

REVOKE ALL ON FUNCTION public.upload_background_ready(),public.claim_next_background_upload(),
  public.upload_queue_payment_relinks(uuid),public.upload_refresh_archive(uuid),public.upload_wake_worker(),
  public.upload_queue_wake_trigger(),public.claim_next_upload_file(uuid),public.claim_upload_slot(uuid,uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.upload_background_ready(),public.claim_next_background_upload(),
  public.upload_queue_payment_relinks(uuid),public.upload_refresh_archive(uuid),public.upload_wake_worker(),
  public.claim_next_upload_file(uuid),public.claim_upload_slot(uuid,uuid) TO service_role;

INSERT INTO public.audit_log(action,entity) VALUES ('install_upload_background_queue','files');
COMMIT;
```

## Read-only postcheck

```sql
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
```

## Undo

```sql
-- Run only after workers have drained; preserve all stored files and completed ingestion.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.files WHERE status IN ('parsing','quarantined') OR
    (parent_file_id IS NOT NULL AND status='uploaded' AND error IS NULL)) THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_MUST_DRAIN_BEFORE_UNDO';
  END IF;
END $$;
DROP TRIGGER upload_queue_insert_wake ON public.files;
DROP TRIGGER upload_queue_update_wake ON public.files;
DROP FUNCTION public.upload_queue_wake_trigger();
DO $$ DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.audit_wake_worker()'::regprocedure) INTO definition;
  definition:=replace(definition,'IF public.upload_wake_worker() THEN RETURN true; END IF; ','');
  EXECUTE definition;
END $$;
CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  PERFORM 1 FROM organizations WHERE id = p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND status IN ('parsing','quarantined')
             AND coalesce(processing_started_at, created_at) > now() - interval '10 minutes') THEN RETURN NULL; END IF;
  SELECT id INTO v_id FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND status = 'uploaded' AND error IS NULL
    ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status = 'quarantined', validation_status = 'quarantined' WHERE id = v_id; END IF;
  RETURN v_id;
END $function$;
CREATE OR REPLACE FUNCTION public.claim_upload_slot(p_org uuid, p_file uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM 1 FROM organizations WHERE id = p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND id <> p_file AND status IN ('parsing','quarantined')
             AND coalesce(processing_started_at, created_at) > now() - interval '10 minutes') THEN RETURN false; END IF;
  UPDATE files SET status = 'quarantined', validation_status = 'quarantined', processing_started_at = now()
   WHERE id = p_file AND org_id = p_org;
  RETURN FOUND;
END $function$;
CREATE OR REPLACE FUNCTION public.upload_fail_overdue()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  WITH expired AS (
    UPDATE public.files SET status = 'failed',
      error = jsonb_build_object('code','UPLOAD_TIMEOUT','message','Failed — please upload again','reason','Processing exceeded 10 minutes.')
    WHERE status IN ('parsing','quarantined')
      AND coalesce(processing_started_at,created_at) <= now() - interval '10 minutes'
    RETURNING id,org_id
  ), logged AS (
    INSERT INTO public.audit_log(org_id,action,entity,entity_id)
    SELECT org_id,'upload_processing_timeout','files',id FROM expired
    RETURNING id
  ) SELECT count(*) INTO n FROM logged;
  RETURN n;
END $function$;
CREATE OR REPLACE FUNCTION public.file_processing_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.error->>'code' = 'UPLOAD_TIMEOUT' THEN
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.error IS DISTINCT FROM OLD.error THEN
      RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('parsing','quarantined')
     AND coalesce(OLD.processing_started_at, OLD.created_at) <= now() - interval '10 minutes'
     AND NEW.status <> 'failed' THEN
    RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE = '55000';
  END IF;
  IF NEW.status = 'quarantined' AND (TG_OP = 'INSERT' OR OLD.status NOT IN ('parsing','quarantined')) THEN
    NEW.processing_started_at := now();
    NEW.processing_attempt_id := gen_random_uuid();
  END IF;
  RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.quarantine_new_file()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ BEGIN NEW.validation_status:='quarantined'; IF NEW.status='uploaded' THEN NEW.status:='quarantined'; END IF; IF NEW.size_bytes>52428800 THEN RAISE EXCEPTION 'File size limit exceeded'; END IF; RETURN NEW; END $function$;
DO $$ BEGIN
  IF md5(pg_get_functiondef('public.claim_next_upload_file(uuid)'::regprocedure)) <> 'f57905e91b687bf60ef348ad56211b2d'
    OR md5(pg_get_functiondef('public.claim_upload_slot(uuid,uuid)'::regprocedure)) <> 'afcaa4da025e57cd31868913ae672477'
    OR md5(pg_get_functiondef('public.upload_fail_overdue()'::regprocedure)) <> '6c5a573d34efd022fb3d2a5e2130f1df'
    OR md5(pg_get_functiondef('public.file_processing_guard()'::regprocedure)) <> '167a1e1eb910e9c2453a3290ce32f3e1'
    OR md5(pg_get_functiondef('public.quarantine_new_file()'::regprocedure)) <> 'a4bab6d1b6caae9a2ec9dbaffdc4489c'
    OR md5(pg_get_functiondef('public.audit_wake_worker()'::regprocedure)) <> '1d5ce0fbac2ac36bca7504808a426942' THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_UNDO_BASELINE_HASH_MISMATCH';
  END IF;
END $$;
DROP FUNCTION public.upload_background_ready(),public.claim_next_background_upload(),
  public.upload_queue_payment_relinks(uuid),public.upload_refresh_archive(uuid),public.upload_wake_worker();
INSERT INTO public.audit_log(action,entity) VALUES ('remove_upload_background_queue','files');
COMMIT;
```
