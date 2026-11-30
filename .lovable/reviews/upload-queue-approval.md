# Upload queue change — approval required

The current queue excludes ZIP members. The preview code is ready to extract first and process one stored file per background call, including deferred payment relinking. Until this SQL is installed, ZIP uploads retain the existing inline behavior.

No new tables, RLS changes, audit math changes, upload-limit changes, or switch changes are proposed. Real uploads stay OFF. The existing ten-minute deadline applies to each claimed file, not the whole ZIP. Existing minute reconciliation is extended; no extra recurring schedule is added.

**Before applying:** take a fresh backup and approve the SQL below. Verify that the configured worker destination runs the new code; an old published worker cannot drain the new queue. No publication is authorized by this request. Installation and disposable-database acceptance remain blocked until these requirements are satisfied.

**Rollback:** wait for the queue to drain; undo refuses while active or unprocessed members exist. It preserves all stored files and ingested records, and adds a separate audit-log entry.

## Proposed SQL (not applied)

```sql
-- PROPOSAL ONLY: do not apply before backup + explicit approval and worker deployment verification.
-- No new tables, RLS, upload switch, limits, audit engines or financial calculations.
SET LOCAL lock_timeout = '5s';

CREATE FUNCTION public.upload_background_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT true $$;

CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND status IN ('parsing','quarantined')
    AND coalesce(processing_started_at,created_at)>now()-interval '10 minutes') THEN RETURN NULL; END IF;
  SELECT f.id INTO v_id FROM files f WHERE f.org_id=p_org AND f.status='uploaded'
    AND f.error IS NULL AND f.deleted_at IS NULL
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'))
    ORDER BY CASE WHEN f.detected_type IN ('835','payment_detail','denial_report') THEN 1 ELSE 0 END,
      f.created_at,f.id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status='quarantined',validation_status='quarantined' WHERE id=v_id; END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.claim_upload_slot(p_org uuid,p_file uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND id<>p_file AND status IN ('parsing','quarantined')
    AND coalesce(processing_started_at,created_at)>now()-interval '10 minutes') THEN RETURN false; END IF;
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
  IF EXISTS (SELECT 1 FROM files WHERE status IN ('parsing','quarantined')) THEN RETURN NULL; END IF;
  FOR v_org IN SELECT org_id FROM files WHERE status='uploaded' AND error IS NULL AND deleted_at IS NULL
    GROUP BY org_id ORDER BY min(created_at) LIMIT 100 LOOP
    v_file:=public.claim_next_upload_file(v_org);
    IF v_file IS NOT NULL THEN RETURN v_file; END IF;
  END LOOP;
  RETURN NULL;
END $$;

CREATE FUNCTION public.upload_queue_payment_relinks(p_org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  UPDATE files SET status='uploaded',error=NULL WHERE org_id=p_org AND deleted_at IS NULL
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
BEGIN
  IF EXISTS (SELECT 1 FROM files WHERE status IN ('parsing','quarantined')) THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM files f WHERE f.status='uploaded' AND f.error IS NULL AND f.deleted_at IS NULL
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed')))
  THEN PERFORM public.call_app_job('audit-worker'); RETURN true; END IF;
  RETURN false;
END $$;

CREATE FUNCTION public.upload_queue_wake_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF (NEW.status='uploaded' AND NEW.error IS NULL) OR NEW.status='parsed' THEN
    PERFORM public.upload_wake_worker();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER upload_queue_wake AFTER INSERT OR UPDATE OF status ON public.files
FOR EACH ROW EXECUTE FUNCTION public.upload_queue_wake_trigger();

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
```

## Undo SQL (not applied)

```sql
-- Run only after workers have drained; preserve all stored files and completed ingestion.
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.files WHERE status IN ('parsing','quarantined') OR
    (parent_file_id IS NOT NULL AND status='uploaded' AND error IS NULL)) THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_MUST_DRAIN_BEFORE_UNDO';
  END IF;
END $$;
DROP TRIGGER upload_queue_wake ON public.files;
DROP FUNCTION public.upload_queue_wake_trigger();
DO $$ DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.audit_wake_worker()'::regprocedure) INTO definition;
  definition:=replace(definition,'IF public.upload_wake_worker() THEN RETURN true; END IF; ','');
  EXECUTE definition;
END $$;
CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND parent_file_id IS NULL AND status IN ('parsing','quarantined')
    AND coalesce(processing_started_at,created_at)>now()-interval '10 minutes') THEN RETURN NULL; END IF;
  SELECT id INTO v_id FROM files WHERE org_id=p_org AND parent_file_id IS NULL AND status='uploaded' AND error IS NULL
    ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status='quarantined',validation_status='quarantined' WHERE id=v_id; END IF;
  RETURN v_id;
END $$;
CREATE OR REPLACE FUNCTION public.claim_upload_slot(p_org uuid,p_file uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND parent_file_id IS NULL AND id<>p_file AND status IN ('parsing','quarantined')
    AND coalesce(processing_started_at,created_at)>now()-interval '10 minutes') THEN RETURN false; END IF;
  UPDATE files SET status='quarantined',validation_status='quarantined',processing_started_at=now()
    WHERE id=p_file AND org_id=p_org;
  RETURN FOUND;
END $$;
DROP FUNCTION public.upload_background_ready(),public.claim_next_background_upload(),
  public.upload_queue_payment_relinks(uuid),public.upload_refresh_archive(uuid),public.upload_wake_worker();
INSERT INTO public.audit_log(action,entity) VALUES ('remove_upload_background_queue','files');
```
