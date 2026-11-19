-- REVIEW ONLY. Restore the old feed and revert the saved callers together.
-- Retain audit, outbox, timestamps and cutoff evidence; this cannot unsend email.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
 IF obj_description('public.publish_admin_alert_v2(text)'::regprocedure,'pg_proc') IS DISTINCT FROM 'admin-alerts-review-v2'
  OR strpos(pg_get_functiondef('public.admin_alerts()'::regprocedure),'-- admin-alerts-review-v2')=0
 THEN RAISE EXCEPTION 'ALERT_UNDO_VERSION_MISMATCH'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.admin_alerts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
SELECT CASE WHEN public.is_admin() THEN public.admin_alerts_for_job()
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','queue_missing','message',m.waiting_engines||' audit engine(s) waiting over 15 minutes with no queue entry','at',m.oldest_at)) FROM public.audit_missing_queue_runs() m),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','queue_recovered','message','Missing audit queue entry recovered; check audit progress','at',l.at)) FROM audit_log l WHERE l.action='audit_queue_missing_requeued' AND l.at>now()-interval '24 hours'),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','upload_timeout','message','Upload processing exceeded 10 minutes; please upload again','at',l.at)) FROM audit_log l WHERE l.action='upload_processing_timeout' AND l.at>now()-interval '7 days'),'[]'::jsonb)
  ELSE '[]'::jsonb END;
$function$;
DROP INDEX public.admin_alert_v2_event_idx;
DROP TRIGGER alert_v2_exclusion ON public.exclusion_checks;
DROP TRIGGER alert_v2_crm ON public.crm_sync_log;
DROP TRIGGER alert_v2_reference ON public.ref_datasets;
DROP TRIGGER alert_v2_icd10 ON public.ref_icd10_releases;
DROP TRIGGER sample_alert_queue_times ON public.sample_encounters;
DROP FUNCTION public.publish_admin_alert_v2(text),public.admin_alert_v2_candidates(text,timestamptz),
 public.note_admin_alert_v2(),public.note_reference_alert_v2(text),public.admin_alert_v2_ready(),public.note_alert_queue_times(),
 public.alert_weekday_seconds(timestamptz,timestamptz);
COMMENT ON COLUMN public.sample_encounters.alert_qa_entered_at IS 'Inactive alert evidence retained after undo';
COMMENT ON COLUMN public.sample_encounters.alert_pending_entered_at IS 'Inactive alert evidence retained after undo';
COMMENT ON COLUMN public.sample_encounters.alert_worker_activity_at IS 'Inactive alert evidence retained after undo';
COMMIT;
