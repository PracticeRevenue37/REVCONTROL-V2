-- PROPOSAL ONLY: restore exact captured functions, retain timestamps/claim/email/audit evidence.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF obj_description('public.publish_admin_alert(text,integer)'::regprocedure,'pg_proc') IS DISTINCT FROM 'admin-alerts-2026-11-16-review-v1' THEN RAISE EXCEPTION 'ALERT_UNDO_VERSION_MISMATCH'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.admin_alerts_for_job()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(a), '[]') from (
    select 'failed_run' as kind, format('%s audit run failed (%s)', o.name, r.id) as message, r.created_at as at
      from audit_runs r join organizations o on o.id = r.org_id where r.status = 'failed' and r.created_at > now() - interval '7 days'
    union all
    select 'reference_refresh', format('Reference refresh failed: %s', dataset), loaded_at from ref_datasets where status = 'failed'
    union all
    select 'reference_overdue', format('Reference data overdue: %s', string_agg(s.dataset, ', ' order by s.dataset)), now()
      from public.ref_due_status() s where s.state = 'overdue' having count(*) > 0
    union all
    select 'crm_failures', format('%s CRM sync failures in the last hour', count(*)), max(at) from crm_sync_log
      where status = 'failed' and at > now() - interval '1 hour' having count(*) > 3
    union all
    select 'exclusion_review', format('%s exclusion match(es) waiting for review', count(*)), max(checked_at) from exclusion_checks
      where result in ('possible_match','confirmed_match') and review_decision is null having count(*) > 0
    union all
    select 'qa_backlog', format('%s encounter(s) in the QA queue for more than 2 business days', count(*)), min(r.created_at)
      from sample_encounters e join audit_runs r on r.id = e.run_id
      where e.review_status in ('ai_done','ai_failed') and r.status in ('running','qa_pending')
        and (select count(*) from generate_series(r.created_at::date + 1, current_date, interval '1 day') d
             where extract(isodow from d) < 6) > 2
      having count(*) > 0
    union all
    select 'deletion_request', format('Deletion request from %s', o.name), d.created_at
      from deletion_requests d join organizations o on o.id = d.org_id where d.status = 'pending'
    union all
    select 'staff_mfa_removal_blocked', format('Staff MFA removal blocked: %s (signed out everywhere, must set up again)', coalesce(p.full_name, 'staff user')), e.created_at
      from security_events e left join profiles p on p.id = e.user_id
      where e.kind = 'staff_mfa_removal_blocked' and e.created_at > now() - interval '7 days'
    union all
    select 'ai_model_retiring', format('AI model %s (%s) %s on %s; activate a prompt version with a supported model',
             m.model, m.tasks, case when m.retire_on < current_date then 'was retired' else 'retires' end, to_char(m.retire_on, 'DD Mon YYYY')), now()
      from public.ai_model_retirements() m where m.retire_on <= current_date + 30
  ) a
$function$;
CREATE OR REPLACE FUNCTION public.audit_alert_engine_problem(p_run uuid, p_engine text, p_final boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_email text; v_msg text; v_key text := 'audit_engine_slow:' || p_run::text || CASE WHEN p_final THEN ':final' ELSE ':retry' END;
BEGIN
  IF NOT public.claim_ops_alert(v_key, p_engine) THEN RETURN; END IF;
  v_msg := format('Audit check "%s" went past its 5-minute limit or failed on audit %s. %s', p_engine, p_run,
    CASE WHEN p_final THEN 'Its retry also failed, so the audit was marked failed. Re-run the check from Admin.' ELSE 'It is being retried once automatically.' END);
  FOR v_email IN SELECT public.admin_emails() LOOP
    PERFORM public.queue_email('00000000-0000-0000-0000-000000000001', 'admin_alert',
      jsonb_build_object('title', 'Audit check taking longer than expected', 'message', v_msg, 'path', '/admin'),
      'ops-alert:' || v_key || ':' || v_email, v_email);
  END LOOP;
  INSERT INTO audit_log (org_id, action, entity, entity_id)
    SELECT org_id, 'ops:alert:failed_audit_run', 'audit_runs', p_run FROM audit_runs WHERE id = p_run;
EXCEPTION WHEN OTHERS THEN NULL;   -- an alert problem must never block the queue
END $function$;
DROP TRIGGER sample_alert_queue_times ON public.sample_encounters;
REVOKE ALL ON FUNCTION public.publish_admin_alert(text,integer),public.admin_alert_counts(),public.alert_weekday_seconds(timestamptz,timestamptz) FROM service_role;
COMMENT ON COLUMN public.sample_encounters.alert_qa_entered_at IS 'Inactive alert evidence retained after undo';
COMMENT ON COLUMN public.sample_encounters.alert_pending_entered_at IS 'Inactive alert evidence retained after undo';
COMMENT ON COLUMN public.sample_encounters.alert_worker_activity_at IS 'Inactive alert evidence retained after undo';
COMMIT;
