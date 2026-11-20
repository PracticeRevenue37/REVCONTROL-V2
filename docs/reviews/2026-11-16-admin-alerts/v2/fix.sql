-- REVIEW ONLY. Coordinate with the saved app changes; never run on live for testing.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
 IF (SELECT value FROM public.engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb
  OR md5(pg_get_functiondef('public.admin_alerts_for_job()'::regprocedure)) <> 'cc2839afef94f540eb27f3d2819f0322'
  OR md5(pg_get_functiondef('public.admin_alerts()'::regprocedure)) <> '84f464cdfd951c7803c7f9311aeacbf1'
  OR md5(pg_get_functiondef('public.audit_alert_engine_problem(uuid,text,boolean)'::regprocedure)) <> '02dda5e409c950ebb8cae1cdbc0d0c21'
 THEN RAISE EXCEPTION 'ALERT_FOUNDATION_DRIFT_OR_UPLOADS_ON'; END IF;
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
GRANT EXECUTE ON FUNCTION public.note_alert_queue_times() TO service_role;
CREATE TRIGGER sample_alert_queue_times BEFORE INSERT OR UPDATE ON public.sample_encounters FOR EACH ROW EXECUTE FUNCTION public.note_alert_queue_times();
CREATE FUNCTION public.alert_weekday_seconds(p_from timestamptz,p_to timestamptz) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT coalesce(sum(greatest(extract(epoch FROM least(p_to,(d+interval '1 day') AT TIME ZONE 'UTC')-greatest(p_from,d AT TIME ZONE 'UTC')),0)),0)
 FROM generate_series(date_trunc('day',p_from AT TIME ZONE 'UTC'),date_trunc('day',p_to AT TIME ZONE 'UTC'),interval '1 day') d
 WHERE extract(isodow FROM d)<6 AND p_to>=p_from
$$;
REVOKE ALL ON FUNCTION public.alert_weekday_seconds(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.alert_weekday_seconds(timestamptz,timestamptz) TO service_role;
-- Fixed event names only. Never copy errors, exclusion identities or patient data.
CREATE FUNCTION public.note_admin_alert_v2() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_TABLE_NAME='exclusion_checks' THEN
  IF NEW.result IN ('possible_match','confirmed_match') AND NEW.review_decision IS NULL
     AND (TG_OP='INSERT' OR NEW.result IS DISTINCT FROM OLD.result) THEN
   INSERT INTO audit_log(action,entity,org_id,at) VALUES('ops:v2:new_exclusion_match','ops',NEW.org_id,clock_timestamp());
  END IF;
 ELSIF TG_TABLE_NAME='crm_sync_log' THEN
  IF NEW.status='failed' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status
     OR OLD.attempts IS DISTINCT FROM NEW.attempts) THEN
   INSERT INTO audit_log(action,entity,org_id,at) VALUES('ops:v2:crm_sync_failed','ops',NEW.org_id,clock_timestamp());
  END IF;
 ELSIF NEW.status='failed' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
  INSERT INTO audit_log(action,entity,at) VALUES('ops:v2:reference_reload_failed',
   CASE WHEN TG_TABLE_NAME='ref_icd10_releases' THEN 'icd10' ELSE to_jsonb(NEW)->>'dataset' END,clock_timestamp());
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER alert_v2_exclusion AFTER INSERT OR UPDATE OF result ON public.exclusion_checks
 FOR EACH ROW EXECUTE FUNCTION public.note_admin_alert_v2();
CREATE TRIGGER alert_v2_crm AFTER INSERT OR UPDATE OF status,attempts ON public.crm_sync_log
 FOR EACH ROW EXECUTE FUNCTION public.note_admin_alert_v2();
CREATE TRIGGER alert_v2_reference AFTER INSERT OR UPDATE OF status ON public.ref_datasets
 FOR EACH ROW EXECUTE FUNCTION public.note_admin_alert_v2();
CREATE TRIGGER alert_v2_icd10 AFTER INSERT OR UPDATE OF status ON public.ref_icd10_releases
 FOR EACH ROW EXECUTE FUNCTION public.note_admin_alert_v2();

-- Existing immediate alerts also cover failures before a reload row could be written.
CREATE FUNCTION public.note_reference_alert_v2(p_dataset text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_dataset IS NULL OR p_dataset !~ '^[a-z0-9_]{1,40}$' OR NOT (p_dataset IN ('leie','sam','icd10') OR
    EXISTS(SELECT 1 FROM ref_datasets WHERE dataset=p_dataset)) THEN RAISE EXCEPTION 'INVALID_REFERENCE_DATASET'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-alert:v2:reference_reload_failed',0));
 IF NOT EXISTS(SELECT 1 FROM audit_log WHERE action='ops:v2:reference_reload_failed' AND entity=p_dataset
   AND at>greatest((SELECT last_sent_at FROM ops_alert_state WHERE kind='admin-alert:v2:installed'),now()-interval '5 minutes')) THEN
  INSERT INTO audit_log(action,entity,at) VALUES('ops:v2:reference_reload_failed',p_dataset,clock_timestamp());
 END IF;
END $$;

CREATE INDEX admin_alert_v2_event_idx ON public.audit_log(action,at) WHERE action IN
 ('ops:v2:reference_reload_failed','ops:v2:crm_sync_failed','ops:v2:new_exclusion_match');

CREATE FUNCTION public.admin_alert_v2_candidates(p_kind text,p_after timestamptz)
RETURNS TABLE(kind text, message text, at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH facts(kind, label, at) AS (
  SELECT p_kind, CASE WHEN p_kind='reference_reload_failed' THEN l.entity ELSE o.name END, l.at
   FROM audit_log l LEFT JOIN organizations o ON o.id=l.org_id
   WHERE p_kind IN ('reference_reload_failed','crm_sync_failed','new_exclusion_match') AND l.action='ops:v2:'||p_kind
    AND l.at>greatest(p_after,(SELECT s.last_sent_at FROM ops_alert_state s WHERE s.kind='admin-alert:v2:installed'))
    AND l.action IN ('ops:v2:reference_reload_failed','ops:v2:crm_sync_failed','ops:v2:new_exclusion_match')
    AND (p_kind<>'new_exclusion_match' OR public.feature_enabled('admin_alerts_extended',l.org_id))
  UNION ALL SELECT 'reference_overdue',s.dataset,s.loaded_at FROM public.ref_due_status() s
   WHERE p_kind='reference_overdue' AND s.state='overdue'
  UNION ALL SELECT 'exclusion_review',o.name,e.checked_at FROM exclusion_checks e JOIN organizations o ON o.id=e.org_id
   WHERE p_kind='exclusion_review' AND e.result IN ('possible_match','confirmed_match') AND e.review_decision IS NULL
  UNION ALL SELECT 'qa_overdue',o.name,coalesce(e.alert_qa_entered_at,r.created_at)
   FROM sample_encounters e JOIN audit_runs r ON r.id=e.run_id JOIN organizations o ON o.id=r.org_id
   WHERE p_kind='qa_overdue' AND r.tier=2 AND r.status IN ('running','qa_pending')
    AND e.review_status IN ('ai_done','ai_failed') AND e.qa_completed_at IS NULL AND
    CASE WHEN e.alert_qa_entered_at IS NULL THEN
     (SELECT count(*) FROM generate_series((r.created_at AT TIME ZONE 'UTC')::date+1,
      (now() AT TIME ZONE 'UTC')::date,interval '1 day') d WHERE extract(isodow FROM d)<6)>2
    ELSE public.alert_weekday_seconds(e.alert_qa_entered_at,now())>172800 END
  UNION ALL SELECT 'deletion_request',o.name,d.created_at FROM deletion_requests d JOIN organizations o ON o.id=d.org_id
   WHERE p_kind='deletion_request' AND d.status='pending'
  UNION ALL SELECT 'tier2_worker_inactive',o.name,
    greatest(min(e.alert_pending_entered_at) FILTER(WHERE e.review_status='pending'),max(e.alert_worker_activity_at),max(e.ai_claimed_at))
   FROM audit_runs r JOIN sample_encounters e ON e.run_id=r.id JOIN organizations o ON o.id=r.org_id
   WHERE p_kind='tier2_worker_inactive' AND r.tier=2 AND r.status='running'
    AND public.feature_enabled('admin_alerts_extended',r.org_id)
   GROUP BY r.id,o.name HAVING count(*) FILTER(WHERE e.review_status='pending')>0
    AND count(*) FILTER(WHERE e.review_status='pending' AND e.alert_pending_entered_at IS NULL)=0
 ), groups AS (
  SELECT f.kind,left(regexp_replace(f.label,'[[:cntrl:]]',' ','g'),60) label,count(*) n,min(f.at) at
   FROM facts f WHERE f.kind<>'tier2_worker_inactive' OR f.at<=now()-interval '30 minutes' GROUP BY 1,2
 ), totals AS (
  SELECT g.*,row_number() OVER (PARTITION BY g.kind ORDER BY g.n DESC,g.label) rn FROM groups g
 )
 SELECT t.kind,format('%s: %s%s.',CASE t.kind
  WHEN 'reference_reload_failed' THEN 'Reference reload failures'
  WHEN 'reference_overdue' THEN 'Overdue reference datasets'
  WHEN 'crm_sync_failed' THEN 'CRM sync failures'
  WHEN 'new_exclusion_match' THEN 'New possible or confirmed exclusion matches'
  WHEN 'exclusion_review' THEN 'Possible or confirmed exclusion matches awaiting review'
  WHEN 'qa_overdue' THEN 'Tier 2 encounters in QA for more than 2 business days'
  WHEN 'deletion_request' THEN 'Deletion requests awaiting review'
  WHEN 'tier2_worker_inactive' THEN 'Tier 2 runs with pending visits and no worker activity for 30 minutes' END,
  sum(t.n),coalesce(' ('||string_agg(format('%s: %s',t.label,t.n),', ' ORDER BY t.rn)
    FILTER(WHERE t.rn<=3 AND t.label IS NOT NULL)||CASE WHEN count(*)>3 THEN ', and more' ELSE '' END||')','')),
  coalesce(min(t.at),now()) FROM totals t GROUP BY t.kind
$$;

CREATE FUNCTION public.admin_alert_v2_ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM ops_alert_state WHERE kind='admin-alert:v2:installed')
$$;

CREATE FUNCTION public.publish_admin_alert_v2(p_kind text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k text:='admin-alert:v2:'||p_kind; last_mail timestamptz; queued timestamptz; pending boolean;
 msg text; recipient text; batch text; deliveries integer:=0; cap interval; legacy text;
BEGIN
 cap:=CASE WHEN p_kind IN ('reference_reload_failed','crm_sync_failed','new_exclusion_match','tier2_worker_inactive') THEN interval '1 hour'
           WHEN p_kind IN ('reference_overdue','exclusion_review','qa_overdue','deletion_request') THEN interval '24 hours' END;
 IF cap IS NULL THEN RAISE EXCEPTION 'UNSUPPORTED_ALERT_KIND'; END IF;
 IF NOT EXISTS(SELECT 1 FROM ops_alert_state WHERE kind='admin-alert:v2:installed') THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(k,0));
 legacy:=CASE p_kind WHEN 'reference_reload_failed' THEN 'reference_refresh' WHEN 'crm_sync_failed' THEN 'crm_failures'
   WHEN 'qa_overdue' THEN 'qa_backlog' ELSE p_kind END;
 SELECT max(e.sent_at) FILTER(WHERE e.status='sent'),bool_or(e.status IN ('pending','failed') AND coalesce(e.attempts,0)<3)
  INTO last_mail,pending FROM email_outbox e WHERE e.template='admin_alert' AND (
  starts_with(e.dedupe_key,k||':') OR starts_with(e.dedupe_key,'alert:'||legacy||':') OR
  starts_with(e.dedupe_key,'ops-alert:'||p_kind||':'));
 SELECT last_sent_at INTO queued FROM ops_alert_state WHERE kind=k;
 IF coalesce(pending,false) OR greatest(last_mail,queued)>clock_timestamp()-cap THEN RETURN NULL; END IF;
 SELECT a.message INTO msg FROM public.admin_alert_v2_candidates(p_kind,last_mail) a;
 IF msg IS NULL THEN RETURN NULL; END IF;
 queued:=clock_timestamp();
 batch:=k||':'||to_char(queued AT TIME ZONE 'UTC','YYYYMMDDHH24MISSUS');
 FOR recipient IN SELECT DISTINCT e FROM public.admin_emails() e WHERE e IS NOT NULL LOOP
  PERFORM public.queue_email('00000000-0000-0000-0000-000000000001','admin_alert',
   jsonb_build_object('title',split_part(msg,':',1),'message',msg,'path','/admin'),batch||':'||recipient,recipient);
  deliveries:=deliveries+1;
 END LOOP;
 IF deliveries=0 THEN RAISE EXCEPTION 'NO_ADMIN_ALERT_RECIPIENT'; END IF;
 INSERT INTO ops_alert_state(kind,last_sent_at) VALUES(k,queued)
  ON CONFLICT(kind) DO UPDATE SET last_sent_at=excluded.last_sent_at;
 INSERT INTO audit_log(action,entity) VALUES('ops:alert:'||p_kind,'ops');
 RETURN msg;
END $$;

REVOKE EXECUTE ON FUNCTION public.note_admin_alert_v2(),public.note_reference_alert_v2(text),
 public.admin_alert_v2_candidates(text,timestamptz),public.admin_alert_v2_ready(),public.publish_admin_alert_v2(text) FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.note_admin_alert_v2(),public.note_reference_alert_v2(text),
 public.admin_alert_v2_candidates(text,timestamptz),public.admin_alert_v2_ready(),public.publish_admin_alert_v2(text) TO service_role;
COMMENT ON FUNCTION public.publish_admin_alert_v2(text) IS 'admin-alerts-review-v2';

CREATE OR REPLACE FUNCTION public.admin_alerts() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 -- admin-alerts-review-v2
 SELECT CASE WHEN public.is_admin() THEN
  coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(public.admin_alerts_for_job()) x
   WHERE x->>'kind' IN ('failed_run','reference_refresh','reference_overdue','crm_failures',
     'exclusion_review','qa_backlog','deletion_request','staff_mfa_removal_blocked','ai_model_retiring')),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM unnest(ARRAY['reference_reload_failed','reference_overdue','crm_sync_failed',
   'new_exclusion_match','exclusion_review','qa_overdue','deletion_request','tier2_worker_inactive']) k
   CROSS JOIN LATERAL public.admin_alert_v2_candidates(k,now()-interval '24 hours') a),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','queue_missing','message',m.waiting_engines||' audit engine(s) waiting over 15 minutes with no queue entry','at',m.oldest_at)) FROM public.audit_missing_queue_runs() m),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','queue_recovered','message','Missing audit queue entry recovered; check audit progress','at',l.at)) FROM audit_log l WHERE l.action='audit_queue_missing_requeued' AND l.at>now()-interval '24 hours'),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','upload_timeout','message','Upload processing exceeded 10 minutes; please upload again','at',l.at)) FROM audit_log l WHERE l.action='upload_processing_timeout' AND l.at>now()-interval '7 days'),'[]'::jsonb)
  ELSE '[]'::jsonb END
$$;
INSERT INTO public.ops_alert_state(kind,last_sent_at) VALUES('admin-alert:v2:installed',clock_timestamp());
COMMIT;
