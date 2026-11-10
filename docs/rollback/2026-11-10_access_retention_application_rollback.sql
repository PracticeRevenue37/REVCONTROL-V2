-- UNAPPLIED rollback companion. Run within the failed application transaction
-- by ROLLBACK first; this file is for a separately committed application.
DROP POLICY IF EXISTS reports_practice_released_versions ON public.reports;
-- Restore report_for_viewer/report_version_history/admin_unpublish_report and
-- retention_due/scrub_due_files from the exact snapshot file FIRST.
-- psql deployment operator: \i docs/rollback/2026-11-10_access_retention_snapshot.sql
-- Only then remove the unused helper; keep the additive column/history intact.
DROP FUNCTION IF EXISTS public.report_release_visible(uuid);
COMMENT ON COLUMN public.reports.withdrawn_at IS 'DEPRECATED after rollback; retain correction history; do not drop.';
-- The canonical retention setting was absent at capture. With maintenance held:
DO $$ BEGIN
 PERFORM public.security_require_step_up(); PERFORM public.require_admin();
 DELETE FROM public.engine_settings WHERE key='retention.days_after_release' AND value='90'::jsonb;
 INSERT INTO public.audit_log(actor_id,action,entity)
 VALUES(auth.uid(),'rollback_setting:retention.days_after_release','engine_settings');
END $$;
-- Stop if the setting changed after application; never remove another admin's value.