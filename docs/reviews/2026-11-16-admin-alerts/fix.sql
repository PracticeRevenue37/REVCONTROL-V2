-- PROPOSAL ONLY: backup + separate SQL go + isolated acceptance required.
-- No schedule, feature activation, historical backfill or engine/math change.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
IF (SELECT value FROM public.engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN RAISE EXCEPTION 'REAL_UPLOADS_NOT_OFF'; END IF;
IF md5(pg_get_functiondef('public.admin_alerts_for_job()'::regprocedure)) <> 'cc2839afef94f540eb27f3d2819f0322' THEN RAISE EXCEPTION 'ALERT_FOUNDATION_DRIFT'; END IF;
IF md5(pg_get_functiondef('public.audit_alert_engine_problem(uuid,text,boolean)'::regprocedure)) <> '02dda5e409c950ebb8cae1cdbc0d0c21' THEN RAISE EXCEPTION 'ALERT_FOUNDATION_DRIFT'; END IF;
END $$;
ALTER TABLE public.sample_encounters ADD COLUMN alert_qa_entered_at timestamptz;
ALTER TABLE public.sample_encounters ADD COLUMN alert_pending_entered_at timestamptz;
ALTER TABLE public.sample_encounters ADD COLUMN alert_worker_activity_at timestamptz;
CREATE FUNCTION public.note_alert_queue_times() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  NEW.alert_pending_entered_at:=NULL; NEW.alert_qa_entered_at:=NULL; NEW.alert_worker_activity_at:=NULL;
  IF NEW.review_status='pending' THEN NEW.alert_pending_entered_at:=statement_timestamp(); END IF;
  IF NEW.review_status IN ('ai_done','ai_failed') THEN NEW.alert_qa_entered_at:=statement_timestamp(); END IF;
 ELSE
  NEW.alert_pending_entered_at:=OLD.alert_pending_entered_at;
  NEW.alert_qa_entered_at:=OLD.alert_qa_entered_at;
  NEW.alert_worker_activity_at:=OLD.alert_worker_activity_at;
  IF NEW.review_status IS DISTINCT FROM OLD.review_status THEN
   NEW.alert_pending_entered_at:=CASE WHEN NEW.review_status='pending' THEN statement_timestamp() END;
   NEW.alert_qa_entered_at:=CASE WHEN NEW.review_status IN ('ai_done','ai_failed') THEN
    CASE WHEN OLD.review_status IN ('ai_done','ai_failed') THEN OLD.alert_qa_entered_at ELSE statement_timestamp() END END;
  END IF;
  IF (NEW.ai_claimed_at IS DISTINCT FROM OLD.ai_claimed_at AND NEW.ai_claimed_at IS NOT NULL)
    OR (OLD.review_status='pending' AND NEW.review_status IN ('ai_done','ai_failed')) THEN
   NEW.alert_worker_activity_at:=statement_timestamp();
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.note_alert_queue_times() FROM PUBLIC,anon,authenticated,sandbox_exec;
-- Trigger-only function: no caller needs EXECUTE.
CREATE TRIGGER sample_alert_queue_times BEFORE INSERT OR UPDATE ON public.sample_encounters FOR EACH ROW EXECUTE FUNCTION public.note_alert_queue_times();
CREATE FUNCTION public.alert_weekday_seconds(p_from timestamptz,p_to timestamptz) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT coalesce(sum(greatest(extract(epoch FROM least(p_to,(d+interval '1 day') AT TIME ZONE 'UTC')-greatest(p_from,d AT TIME ZONE 'UTC')),0)),0)
 FROM generate_series(date_trunc('day',p_from AT TIME ZONE 'UTC'),date_trunc('day',p_to AT TIME ZONE 'UTC'),interval '1 day') d
 WHERE extract(isodow FROM d)<6 AND p_to>=p_from
$$;
REVOKE ALL ON FUNCTION public.alert_weekday_seconds(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.alert_weekday_seconds(timestamptz,timestamptz) TO service_role;
-- Missing flag stays OFF; the existing reviewed Product control may create it later.
CREATE FUNCTION public.admin_alert_counts() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH enabled_orgs AS (SELECT id FROM organizations WHERE public.feature_enabled('admin_alerts_extended',id)), a AS (
 SELECT 'failed_audit_run' kind,count(*) n,min(r.finished_at) at FROM audit_runs r JOIN feature_flags flag ON flag.flag='admin_alerts_extended' AND flag.enabled
 WHERE r.status='failed' AND r.org_id IN (SELECT id FROM enabled_orgs) AND r.finished_at>=flag.updated_at
 AND r.finished_at>coalesce((SELECT last_sent_at FROM ops_alert_state WHERE kind='admin-hourly:failed_audit_run'),'-infinity'::timestamptz) HAVING count(*)>0
 UNION ALL SELECT 'reference_reload_failed',count(*),max(d.started_at) FROM ref_datasets d WHERE d.dataset IN ('leie','sam','mpfs') AND
 (d.status='failed' OR EXISTS(SELECT 1 FROM ref_reload_runs rr WHERE rr.dataset=d.dataset AND rr.status='failed' AND rr.started_at>coalesce(d.loaded_at,'-infinity'::timestamptz))) HAVING count(*)>0
 UNION ALL SELECT 'reference_overdue',count(*),min(loaded_at) FROM public.ref_due_status() WHERE dataset IN ('leie','sam','mpfs') AND state='overdue' HAVING count(*)>0
 UNION ALL SELECT 'crm_sync_failed',count(*),max(coalesce(last_attempt_at,at)) FROM crm_sync_log WHERE status='failed' AND org_id IN (SELECT id FROM enabled_orgs) HAVING count(*)>0
 UNION ALL SELECT 'new_exclusion_match',count(*),max(e.checked_at) FROM exclusion_checks e JOIN feature_flags flag ON flag.flag='admin_alerts_extended' AND flag.enabled
 WHERE e.org_id IN (SELECT id FROM enabled_orgs) AND e.result='possible_match' AND e.review_decision IS NULL
 AND e.checked_at>=flag.updated_at AND e.checked_at>coalesce((SELECT last_sent_at FROM ops_alert_state WHERE kind='admin-hourly:new_exclusion_match'),'-infinity'::timestamptz) HAVING count(*)>0
 UNION ALL SELECT 'qa_overdue',count(*),min(e.alert_qa_entered_at) FROM sample_encounters e JOIN audit_runs r ON r.id=e.run_id
 WHERE r.tier=2 AND r.status IN ('running','qa_pending') AND e.review_status IN ('ai_done','ai_failed') AND e.qa_completed_at IS NULL
 AND e.org_id IN (SELECT id FROM enabled_orgs) AND public.alert_weekday_seconds(e.alert_qa_entered_at,now())>172800 HAVING count(*)>0
 UNION ALL SELECT 'tier2_worker_inactive',count(*),min(x.last_activity) FROM (
 SELECT r.id,greatest(min(e.alert_pending_entered_at) FILTER(WHERE e.review_status='pending'),max(e.alert_worker_activity_at)) last_activity
 FROM audit_runs r JOIN sample_encounters e ON e.run_id=r.id WHERE r.tier=2 AND r.status='running' AND r.org_id IN (SELECT id FROM enabled_orgs)
 GROUP BY r.id HAVING count(*) FILTER(WHERE e.review_status='pending')>0 AND count(*) FILTER(WHERE e.review_status='pending' AND e.alert_pending_entered_at IS NULL)=0
 ) x WHERE x.last_activity<=now()-interval '30 minutes' HAVING count(*)>0
 ) SELECT coalesce(jsonb_agg(jsonb_build_object('kind',kind,'count',n,'message',n||' item(s) require internal administrator review.','at',at)),'[]'::jsonb) FROM a
$$;
REVOKE ALL ON FUNCTION public.admin_alert_counts() FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.admin_alert_counts() TO service_role;
CREATE FUNCTION public.publish_admin_alert(p_kind text,p_count integer DEFAULT 1) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_claim boolean; v_email text; v_n integer:=0; v_slot text; v_title text; v_key text:='admin-hourly:'||p_kind;
BEGIN
 IF p_count<1 OR p_count IS NULL THEN RAISE EXCEPTION 'INVALID_ALERT_COUNT'; END IF;
 v_title:=CASE p_kind
 WHEN 'failed_audit_run' THEN 'Failed audit run'
 WHEN 'reference_reload_failed' THEN 'Reference refresh failed'
 WHEN 'reference_overdue' THEN 'Reference refresh overdue'
 WHEN 'crm_sync_failed' THEN 'CRM synchronization failed'
 WHEN 'new_exclusion_match' THEN 'New possible exclusion matches'
 WHEN 'qa_overdue' THEN 'Tier 2 QA older than two business days'
 WHEN 'tier2_worker_inactive' THEN 'Tier 2 worker inactive for 30 minutes'
 WHEN 'queue_stale' THEN 'Audit queue delayed'
 WHEN 'email_delivery_low' THEN 'Email delivery needs attention'
 WHEN 'failed_logins_account' THEN 'Repeated failed sign-ins'
 WHEN 'ai_errors' THEN 'AI service errors'
 WHEN 'audit_chain_broken' THEN 'Audit log integrity check failed'
 WHEN 'sam_key_failed' THEN 'SAM key needs attention'
 WHEN 'email_daily_limit_near' THEN 'Email sending near daily limit'
 WHEN 'tier2_review_paused' THEN 'Chart review paused'
 WHEN 'deletion_request' THEN 'Deletion requests awaiting review'
 WHEN 'staff_mfa_removal_blocked' THEN 'Staff MFA removal blocked'
 WHEN 'ai_model_retiring' THEN 'AI model needs replacement' END;
 IF v_title IS NULL THEN RAISE EXCEPTION 'UNSUPPORTED_ALERT_KIND'; END IF;
 IF p_kind IN ('failed_audit_run','crm_sync_failed','new_exclusion_match','qa_overdue','tier2_worker_inactive') AND NOT EXISTS
  (SELECT 1 FROM organizations WHERE public.feature_enabled('admin_alerts_extended',id)) THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM profiles p JOIN auth.users u ON u.id=p.id WHERE p.role='admin' AND p.org_id='00000000-0000-0000-0000-000000000001'
  AND p.deactivated_at IS NULL AND u.email IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=now())) THEN RAISE EXCEPTION 'NO_INTERNAL_ADMIN_RECIPIENT'; END IF;
 v_claim:=public.claim_ops_alert(v_key,NULL);
 IF NOT v_claim THEN RETURN false; END IF;
 SELECT to_char(last_sent_at AT TIME ZONE 'UTC','YYYYMMDDHH24MISSUS') INTO v_slot FROM ops_alert_state WHERE kind=v_key;
 FOR v_email IN SELECT DISTINCT u.email::text FROM profiles p JOIN auth.users u ON u.id=p.id WHERE p.role='admin' AND p.org_id='00000000-0000-0000-0000-000000000001'
  AND p.deactivated_at IS NULL AND u.email IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=now()) LOOP
  PERFORM public.queue_email('00000000-0000-0000-0000-000000000001','admin_alert',jsonb_build_object('title',v_title,'message',p_count||' item(s) require internal administrator review.'),'admin-hourly:'||p_kind||':'||v_slot||':'||v_email,v_email);
  v_n:=v_n+1;
 END LOOP;
 IF v_n=0 THEN RAISE EXCEPTION 'NO_INTERNAL_ADMIN_RECIPIENT'; END IF;
 INSERT INTO audit_log(action,entity) VALUES('ops:alert:'||p_kind,'ops');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.publish_admin_alert(text,integer) FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.publish_admin_alert(text,integer) TO service_role;
COMMENT ON FUNCTION public.publish_admin_alert(text,integer) IS 'admin-alerts-2026-11-16-review-v1';
CREATE OR REPLACE FUNCTION public.audit_alert_engine_problem(p_run uuid,p_engine text,p_final boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 -- Behind the off switch: only runs of enabled practices that fail after the switch was turned on.
 IF p_final AND EXISTS(SELECT 1 FROM audit_runs r JOIN feature_flags flag ON flag.flag='admin_alerts_extended' AND flag.enabled
  WHERE r.id=p_run AND r.status='failed' AND public.feature_enabled('admin_alerts_extended',r.org_id)
  AND coalesce(r.finished_at,now())>=flag.updated_at) THEN PERFORM public.publish_admin_alert('failed_audit_run',1); END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
CREATE OR REPLACE FUNCTION public.admin_alerts_for_job()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(a), '[]') from (
    select x->>'kind' kind,x->>'message' message,(x->>'at')::timestamptz at FROM jsonb_array_elements(public.admin_alert_counts()) x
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
-- Replaced existing functions keep their current grants (postgres, service_role only).
COMMIT;
