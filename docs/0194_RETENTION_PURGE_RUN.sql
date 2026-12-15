-- UNAPPLIED. Run in your own Supabase SQL editor. Switch remains OFF.
BEGIN;
DO $journal$ BEGIN
 IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 194 OR (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '0ac5ce5254000774c6e514daefbefbf53c806b28ea00757a9cd8c7ed11177329' THEN RAISE EXCEPTION 'STOP: journal must end at 0193 (194 rows)'; END IF;
END $journal$;
-- 0194 UNAPPLIED: logged, default-OFF retention. No storage metadata writes and no saved report rewrites.
DO $preflight$ BEGIN
 IF to_regclass('public.retention_purges') IS NOT NULL THEN RAISE EXCEPTION 'STOP: retention_purges already exists'; END IF;
 IF md5(pg_get_functiondef('public.admin_set_setting(text,jsonb)'::regprocedure)) <> '53d904283aad5b9272d78a9a74aff8a4' THEN RAISE EXCEPTION 'STOP: setting function changed'; END IF;
 IF md5(pg_get_functiondef('public.admin_decide_deletion(uuid,boolean)'::regprocedure)) <> 'f4cf6e59c42a023fe4d2561f25af3164' THEN RAISE EXCEPTION 'STOP: deletion approval changed'; END IF;
 IF md5(pg_get_functiondef('public.contract_snapshot_guard()'::regprocedure)) <> '8d524c57ec78be07cd0ff04b7282f0b1' THEN RAISE EXCEPTION 'STOP: contract snapshot guard changed'; END IF;
END $preflight$;

CREATE TABLE public.retention_purges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 org_id uuid NOT NULL REFERENCES public.organizations(id),
 request_id uuid REFERENCES public.deletion_requests(id),
 reason text NOT NULL,
 status text NOT NULL DEFAULT 'pending',
 pending_paths text[] NOT NULL DEFAULT '{}',
 file_count integer NOT NULL DEFAULT 0,
 row_counts jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz
);
GRANT SELECT ON public.retention_purges TO authenticated;
GRANT ALL ON public.retention_purges TO service_role;
ALTER TABLE public.retention_purges ENABLE ROW LEVEL SECURITY;
CREATE POLICY retention_admin_read ON public.retention_purges FOR SELECT TO authenticated
 USING(public.security_session_valid() AND public.is_admin());
CREATE UNIQUE INDEX retention_pending_org ON public.retention_purges(org_id) WHERE status='pending';
CREATE UNIQUE INDEX retention_request_once ON public.retention_purges(request_id) WHERE request_id IS NOT NULL;
CREATE INDEX retention_pending_created ON public.retention_purges(status,created_at);
CREATE FUNCTION public.retention_touch() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $fn$
BEGIN NEW.updated_at:=clock_timestamp(); RETURN NEW; END $fn$;
REVOKE ALL ON FUNCTION public.retention_touch() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_touch() TO service_role;
CREATE TRIGGER retention_touch BEFORE UPDATE ON public.retention_purges FOR EACH ROW EXECUTE FUNCTION public.retention_touch();
INSERT INTO public.engine_settings(key,value) VALUES('retention.purge_enabled','false'::jsonb);

-- Pure shape check: masking a claim number is not aggregate retention. Hold instead of rewriting reports.
CREATE FUNCTION public.retention_has_detail(p jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $fn$
DECLARE k text; v jsonb;
BEGIN
 IF jsonb_typeof(p)='object' THEN
  FOR k,v IN SELECT * FROM jsonb_each(p) LOOP
   IF k IN ('claim_number','patient_hash','patient_masked','patient_id','patient_name','member_id','dob','dos','line_ids','claim_line_id','claim_id','line_id')
       AND v NOT IN ('null'::jsonb,'[]'::jsonb,'""'::jsonb) THEN RETURN true; END IF;
   IF public.retention_has_detail(v) THEN RETURN true; END IF;
  END LOOP;
 ELSIF jsonb_typeof(p)='array' THEN
  FOR v IN SELECT * FROM jsonb_array_elements(p) LOOP IF public.retention_has_detail(v) THEN RETURN true; END IF; END LOOP;
 END IF;
 RETURN false;
END $fn$;
REVOKE ALL ON FUNCTION public.retention_has_detail(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_has_detail(jsonb) TO service_role;

-- An inventory fail-closed boundary; adding a practice-owned table requires classification here.
CREATE FUNCTION public.retention_inventory() RETURNS void LANGUAGE plpgsql SET search_path=public AS $fn$
DECLARE t text;
BEGIN
 FOR t IN SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables b USING(table_schema,table_name)
  WHERE c.table_schema='public' AND c.column_name='org_id' AND b.table_type='BASE TABLE' LOOP
  IF NOT t=ANY(ARRAY['action_items','adjustment_line_reviews','adjustment_reviews','ai_reviews','appeal_status_events','appeals','ar_snapshots','audit_job_runs','audit_log','audit_runs','baa_agreements','call_requests','chart_notes','claim_lines','claim_versions','claims','column_mappings','connection_files','connections','contract_benchmarks','contract_line_calculations','conversion_events','cpt_frequency','crm_sync_log','deletion_requests','denials','education_sessions','email_outbox','engine_job_attempts','engine_jobs','enterprise_clients','enterprise_pdf_links','enterprise_webhook_events','enterprise_webhooks','exclusion_checks','exclusion_clearances','fee_schedules','files','findings','free_audit_fingerprints','free_audit_reviews','invitations','ledger_archive_20261110','locations','monitoring_alerts','monitoring_no_data','monthly_metrics','org_assignments','organization_api_keys','organization_sso','overturn_rates','patient_ar_snapshots','payer_contracts','payers','profiles','provider_scores','providers','qa_review_sessions','qa_reviews','questionnaire_responses','recovery_events','recovery_ledger','recovery_limits','rejection_events','remits','report_metric_claims','report_view_receipts','reports','sample_encounters','scrub_batches','scrub_claims','scrub_evaluations','scrub_events','scrub_lines','scrub_payer_policies','server_errors','staff_roster','summit_demo_batches','support_tickets','sync_runs','system_connection_requests','tier2_cancel_reasons','upload_batches','upload_limit_overrides','retention_purges']) THEN RAISE EXCEPTION 'RETENTION_UNCLASSIFIED_TABLE'; END IF;
 END LOOP;
END $fn$;
REVOKE ALL ON FUNCTION public.retention_inventory() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_inventory() TO service_role;

-- Only this worker's active purge may delete a published contract drill-down.
CREATE OR REPLACE FUNCTION public.contract_snapshot_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $function$
BEGIN
 IF TG_OP='DELETE' AND auth.role()='service_role' AND EXISTS(
  SELECT 1 FROM public.retention_purges p WHERE p.org_id=OLD.org_id AND p.status='pending'
   AND p.id::text=current_setting('app.retention_purge_id',true)) THEN RETURN OLD; END IF;
 IF EXISTS(SELECT 1 FROM reports WHERE run_id=coalesce(NEW.run_id,OLD.run_id) AND published_at IS NOT NULL) THEN RAISE EXCEPTION 'PUBLISHED_CALCULATION_IMMUTABLE'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.contract_snapshot_guard() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contract_snapshot_guard() TO service_role;

CREATE FUNCTION public.purge_practice_data(p_org uuid,p_reason text,p_request uuid DEFAULT NULL) RETURNS uuid
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $fn$
DECLARE o public.organizations; p public.retention_purges; paths text[]; n bigint; counts jsonb:='{}'; before_reports text; before_money text; paths_check text;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF NOT coalesce((SELECT value='true'::jsonb FROM public.engine_settings WHERE key='retention.purge_enabled'),false) THEN RAISE EXCEPTION 'RETENTION_DISABLED'; END IF;
 IF p_reason NOT IN ('retention','deletion_request') OR p_reason IS NULL THEN RAISE EXCEPTION 'RETENTION_REASON_INVALID'; END IF;
 PERFORM public.retention_inventory();
 SELECT * INTO o FROM public.organizations WHERE id=p_org FOR UPDATE;
 IF o.id IS NULL OR coalesce(o.is_internal,false) THEN RAISE EXCEPTION 'RETENTION_INTERNAL_REFUSED'; END IF;
 IF p_reason='deletion_request' THEN
  PERFORM 1 FROM public.deletion_requests WHERE id=p_request AND org_id=p_org AND status='approved' AND approved_by IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RETENTION_APPROVAL_REQUIRED'; END IF;
 END IF;
 SELECT * INTO p FROM public.retention_purges WHERE org_id=p_org AND status='pending';
 IF p.id IS NOT NULL THEN
  IF p_request IS NOT NULL AND p.request_id IS NULL THEN UPDATE retention_purges SET request_id=p_request,reason=p_reason WHERE id=p.id; END IF;
  RETURN p.id;
 END IF;
 IF p_reason='retention' AND (coalesce(o.is_test,false) OR coalesce(o.is_client,false) OR NOT EXISTS(SELECT 1 FROM public.retention_due() d WHERE d=p_org)) THEN RAISE EXCEPTION 'RETENTION_NOT_DUE'; END IF;
 IF p_request IS NOT NULL THEN
  SELECT * INTO p FROM public.retention_purges WHERE request_id=p_request;
  IF p.id IS NOT NULL THEN RETURN p.id; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM audit_runs WHERE org_id=p_org AND status IN ('queued','running','scoring','awaiting_notes','qa_pending'))
 OR EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status IN ('parsing','quarantined'))
 OR EXISTS(SELECT 1 FROM upload_batches WHERE org_id=p_org AND closes_at>now()) THEN RAISE EXCEPTION 'RETENTION_BUSY'; END IF;
 IF EXISTS(SELECT 1 FROM reports WHERE org_id=p_org AND (public.retention_has_detail(payload) OR pdf_path IS NOT NULL))
 OR EXISTS(SELECT 1 FROM audit_runs WHERE org_id=p_org AND public.retention_has_detail(totals))
 OR EXISTS(SELECT 1 FROM summit_demo_batches WHERE org_id=p_org AND removed_at IS NULL) THEN RAISE EXCEPTION 'RETENTION_SAVED_DETAIL_HOLD'; END IF;
 SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY id)::text,'')) INTO before_reports FROM reports r WHERE org_id=p_org;
 SELECT md5(coalesce(jsonb_agg(jsonb_build_array(id,identified_amount,target_amount,baseline_paid,status,recovered_amount,evidence->'won_amount') ORDER BY id)::text,'')) INTO before_money FROM recovery_ledger WHERE org_id=p_org;
 -- Include unregistered orphan uploads, but never a retained signed BAA.
 SELECT coalesce(array_agg(DISTINCT name),'{}') INTO paths FROM storage.objects
 WHERE bucket_id='uploads' AND split_part(name,'/',1)=p_org::text
 AND NOT EXISTS(SELECT 1 FROM baa_agreements b WHERE b.org_id=p_org AND b.pdf_path=name);
 IF EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND split_part(storage_path,'/',1)<>p_org::text) THEN RAISE EXCEPTION 'RETENTION_PATH_INVALID'; END IF;
 SELECT ARRAY(SELECT DISTINCT x FROM unnest(paths || ARRAY(SELECT storage_path FROM files WHERE org_id=p_org)) x
 WHERE NOT EXISTS(SELECT 1 FROM baa_agreements b WHERE b.org_id=p_org AND b.pdf_path=x)) INTO paths;
 INSERT INTO retention_purges(org_id,request_id,reason,pending_paths,file_count) VALUES(p_org,p_request,p_reason,paths,cardinality(paths)) RETURNING * INTO p;
 PERFORM set_config('app.retention_purge_id',p.id::text,true);
 -- Preserve financial columns, detach clinical links and remove free-text/evidence from retained work items.
 UPDATE findings SET claim_line_id=NULL,sample_encounter_id=NULL,title=engine||': '||category,detail=NULL,fix_recommendation=NULL,
  evidence=coalesce((SELECT jsonb_object_agg(k,v) FROM jsonb_each(coalesce(evidence,'{}')) e(k,v) WHERE jsonb_typeof(v)='number'),'{}') WHERE org_id=p_org;
 UPDATE recovery_ledger SET claim_line_id=NULL,appeal_id=NULL,source_key=id::text,title=engine||': '||category,owner=NULL,notes=NULL,skip_reason=NULL,
  evidence=coalesce((SELECT jsonb_object_agg(k,v) FROM jsonb_each(coalesce(evidence,'{}')) e(k,v) WHERE jsonb_typeof(v)='number'),'{}') WHERE org_id=p_org;
 UPDATE action_items SET notes=NULL,owner=NULL,title='Retained action' WHERE org_id=p_org;
 UPDATE audit_job_runs SET result='{}' WHERE org_id=p_org;
 UPDATE summit_demo_batches SET ledger_backup='[]',remit_backup='[]',line_backup='[]',claim_ids='{}',payment_line_ids='{}' WHERE org_id=p_org;
 DELETE FROM public.appeal_status_events WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('appeal_status_events',n);
 DELETE FROM public.appeals WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('appeals',n);
 DELETE FROM public.adjustment_line_reviews WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('adjustment_line_reviews',n);
 DELETE FROM public.adjustment_reviews WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('adjustment_reviews',n);
 DELETE FROM public.qa_reviews WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('qa_reviews',n);
 DELETE FROM public.qa_review_sessions WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('qa_review_sessions',n);
 DELETE FROM public.chart_notes WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('chart_notes',n);
 DELETE FROM public.ai_reviews WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('ai_reviews',n);
 DELETE FROM public.sample_encounters WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('sample_encounters',n);
 DELETE FROM public.report_metric_claims WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('report_metric_claims',n);
 DELETE FROM public.contract_line_calculations WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('contract_line_calculations',n);
 DELETE FROM public.scrub_events WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('scrub_events',n);
 DELETE FROM public.scrub_evaluations WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('scrub_evaluations',n);
 DELETE FROM public.scrub_lines WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('scrub_lines',n);
 DELETE FROM public.scrub_claims WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('scrub_claims',n);
 DELETE FROM public.scrub_batches WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('scrub_batches',n);
 DELETE FROM public.rejection_events WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('rejection_events',n);
 DELETE FROM public.patient_ar_snapshots WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('patient_ar_snapshots',n);
 DELETE FROM public.claim_versions WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('claim_versions',n);
 DELETE FROM public.denials WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('denials',n);
 DELETE FROM public.remits WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('remits',n);
 DELETE FROM public.claim_lines WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('claim_lines',n);
 DELETE FROM public.claims WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('claims',n);
 DELETE FROM public.cpt_frequency WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('cpt_frequency',n);
 DELETE FROM public.ar_snapshots WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('ar_snapshots',n);
 DELETE FROM public.connection_files WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('connection_files',n);
 DELETE FROM public.education_sessions WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('education_sessions',n);
 DELETE FROM public.ledger_archive_20261110 WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('ledger_archive_20261110',n);
 DELETE FROM public.files WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('files',n);
 DELETE FROM public.upload_batches WHERE org_id=p_org; GET DIAGNOSTICS n=ROW_COUNT; counts:=counts||jsonb_build_object('upload_batches',n);
 SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY id)::text,'')) INTO paths_check FROM reports r WHERE org_id=p_org;
 IF paths_check IS DISTINCT FROM before_reports THEN RAISE EXCEPTION 'RETENTION_REPORT_CHANGED'; END IF;
 SELECT md5(coalesce(jsonb_agg(jsonb_build_array(id,identified_amount,target_amount,baseline_paid,status,recovered_amount,evidence->'won_amount') ORDER BY id)::text,'')) INTO paths_check FROM recovery_ledger WHERE org_id=p_org;
 IF paths_check IS DISTINCT FROM before_money THEN RAISE EXCEPTION 'RETENTION_FINANCIAL_CHANGED'; END IF;
 UPDATE organizations SET phi_purged_at=now() WHERE id=p_org;
 UPDATE retention_purges SET row_counts=counts WHERE id=p.id;
 INSERT INTO audit_log(org_id,action,entity,entity_id) VALUES(p_org,'retention_data_purged:'||counts::text,'retention_purges',p.id);
 RETURN p.id;
END $fn$;
REVOKE ALL ON FUNCTION public.purge_practice_data(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.purge_practice_data(uuid,text,uuid) TO service_role;

-- Each acknowledged storage batch is durable; SQL never deletes storage.objects metadata.
CREATE FUNCTION public.retention_finish_batch(p_purge uuid,p_paths text[],p_failed boolean DEFAULT false) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE p public.retention_purges;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF NOT coalesce((SELECT value='true'::jsonb FROM engine_settings WHERE key='retention.purge_enabled'),false) THEN RAISE EXCEPTION 'RETENTION_DISABLED'; END IF;
 SELECT * INTO p FROM retention_purges WHERE id=p_purge FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'RETENTION_NOT_FOUND'; END IF;
 IF p.status='completed' THEN RETURN p.status; END IF;
 IF p_failed THEN
  INSERT INTO audit_log(org_id,action,entity,entity_id) VALUES(p.org_id,'retention_storage_failed','retention_purges',p.id);
  RETURN 'pending';
 END IF;
 IF NOT coalesce(p_paths,'{}') <@ p.pending_paths THEN RAISE EXCEPTION 'RETENTION_PATH_INVALID'; END IF;
 UPDATE retention_purges SET pending_paths=ARRAY(SELECT x FROM unnest(p.pending_paths) x WHERE NOT x=ANY(coalesce(p_paths,'{}'))) WHERE id=p.id RETURNING * INTO p;
 IF cardinality(p.pending_paths)=0 THEN
  UPDATE retention_purges SET status='completed',completed_at=now() WHERE id=p.id;
  UPDATE deletion_requests SET status='completed',completed_at=now() WHERE id=p.request_id AND status='approved';
  INSERT INTO audit_log(org_id,action,entity,entity_id) VALUES(p.org_id,'retention_completed','retention_purges',p.id);
  RETURN 'completed';
 END IF;
 RETURN 'pending';
END $fn$;
REVOKE ALL ON FUNCTION public.retention_finish_batch(uuid,text[],boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_finish_batch(uuid,text[],boolean) TO service_role;

CREATE FUNCTION public.retention_work(p_deletions_only boolean DEFAULT false,p_request uuid DEFAULT NULL)
 RETURNS TABLE(org_id uuid,reason text,request_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT q.o,q.r,q.d FROM (
  SELECT p.org_id o,p.reason r,p.request_id d,0 priority,p.created_at at FROM retention_purges p WHERE p.status='pending' AND (NOT p_deletions_only OR p.request_id IS NOT NULL) AND (p_request IS NULL OR p.request_id=p_request)
  UNION ALL SELECT d.org_id,'deletion_request',d.id,1,d.created_at FROM deletion_requests d WHERE d.status='approved' AND (p_request IS NULL OR d.id=p_request)
  AND NOT EXISTS(SELECT 1 FROM retention_purges p WHERE p.org_id=d.org_id AND p.status='pending')
  UNION ALL SELECT d,'retention',NULL::uuid,2,now() FROM retention_due() d WHERE NOT p_deletions_only AND p_request IS NULL
  AND NOT EXISTS(SELECT 1 FROM deletion_requests r WHERE r.org_id=d AND r.status='approved')
  AND NOT EXISTS(SELECT 1 FROM retention_purges p WHERE p.org_id=d AND p.status='pending')
 ) q ORDER BY priority,at,o LIMIT 5;
END $fn$;
REVOKE ALL ON FUNCTION public.retention_work(boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_work(boolean,uuid) TO service_role;

CREATE FUNCTION public.admin_retention_status() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 PERFORM public.require_admin();
 RETURN jsonb_build_object('enabled',coalesce((SELECT value='true'::jsonb FROM engine_settings WHERE key='retention.purge_enabled'),false),
 'due',coalesce((SELECT jsonb_agg(jsonb_build_object('name',o.name,'last_report',r.at,'last_upload',f.at,'detail_hold',EXISTS(SELECT 1 FROM reports rp WHERE rp.org_id=o.id AND (public.retention_has_detail(rp.payload) OR rp.pdf_path IS NOT NULL)))) FROM organizations o
 CROSS JOIN LATERAL(SELECT max(published_at) at FROM reports WHERE org_id=o.id) r
 CROSS JOIN LATERAL(SELECT max(created_at) at FROM files WHERE org_id=o.id) f WHERE o.id IN(SELECT retention_due())),'[]'),
 'pending', (SELECT count(*) FROM retention_purges WHERE status='pending'));
END $fn$;
REVOKE ALL ON FUNCTION public.admin_retention_status() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_retention_status() TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.admin_set_setting(p_key text, p_value jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM public.security_require_step_up();
  PERFORM public.require_admin();
  IF p_key IN ('retention.days_after_release','retention.prospect_days') THEN
    p_key:='retention.prospect_days';
    IF jsonb_typeof(p_value) IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'RETENTION_DAYS_INVALID';
    END IF;
    IF (p_value::text)::numeric <> trunc((p_value::text)::numeric)
      OR (p_value::text)::numeric NOT BETWEEN 1 AND 3650 THEN
      RAISE EXCEPTION 'RETENTION_DAYS_INVALID';
    END IF;
    INSERT INTO public.engine_settings(key,value,updated_by,updated_at)
      VALUES(p_key,p_value,auth.uid(),now())
      ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,
        updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at;
  ELSIF p_key='retention.purge_enabled' THEN
    IF jsonb_typeof(p_value) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'RETENTION_SWITCH_INVALID'; END IF;
    UPDATE public.engine_settings SET value=p_value,updated_by=auth.uid(),updated_at=now() WHERE key=p_key;
    IF NOT FOUND THEN RAISE EXCEPTION 'RETENTION_NOT_INSTALLED'; END IF;
  ELSE
    UPDATE public.engine_settings SET value=p_value,updated_by=auth.uid(),updated_at=now()
      WHERE key=p_key;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unknown setting %',p_key; END IF;
  END IF;
  INSERT INTO public.audit_log(actor_id,action,entity)
    VALUES(auth.uid(),'update_setting:'||p_key,'engine_settings');
END $$;

REVOKE ALL ON FUNCTION public.admin_set_setting(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_set_setting(text,jsonb) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.admin_decide_deletion(p_request uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d record;
begin
  perform public.require_admin();
  perform public.security_require_step_up();
  update deletion_requests set status = case when p_approve then 'approved' else 'rejected' end, approved_by = auth.uid()
  where id = p_request and status = 'pending' returning * into d;
  if d is null then raise exception 'Request not found or already decided'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), d.org_id, case when p_approve then 'approve_deletion' else 'reject_deletion' end, 'deletion_requests', p_request);
end $function$;
REVOKE ALL ON FUNCTION public.admin_decide_deletion(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_decide_deletion(uuid,boolean) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.scrub_due_files()
 RETURNS TABLE(id uuid, org_id uuid, storage_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT f.id,f.org_id,f.storage_path FROM public.files f
 WHERE f.intake_purpose='pre_submission' AND f.org_id IN (SELECT public.retention_due())
 AND f.created_at<now()-make_interval(days=>public.get_setting('retention.prospect_days',90)::int)
 ORDER BY f.created_at,f.id LIMIT 100
$function$;
REVOKE ALL ON FUNCTION public.scrub_due_files() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.scrub_due_files() TO service_role;

CREATE OR REPLACE FUNCTION public.retention_due()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT o.id FROM public.organizations o
 CROSS JOIN LATERAL(SELECT max(f.created_at) AS last_upload FROM public.files f WHERE f.org_id=o.id) f
 CROSS JOIN LATERAL(SELECT max(r.published_at) AS last_release FROM public.reports r WHERE r.org_id=o.id) r
 WHERE NOT coalesce(o.is_internal,false) AND NOT coalesce(o.is_client,false)
 AND NOT coalesce(o.is_test,false) AND o.phi_purged_at IS NULL AND f.last_upload IS NOT NULL AND r.last_release IS NOT NULL
 AND greatest(r.last_release,f.last_upload)<now()-make_interval(days=>public.get_setting('retention.prospect_days',90)::int)
 AND NOT EXISTS(SELECT 1 FROM public.audit_runs a WHERE a.org_id=o.id AND a.status IN ('queued','running','scoring','awaiting_notes','qa_pending'))
 AND NOT EXISTS(SELECT 1 FROM public.files x WHERE x.org_id=o.id AND x.status IN ('parsing','quarantined'))
$function$;
REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;
ALTER FUNCTION public.purge_practice_data(uuid,text,uuid) OWNER TO postgres;
ALTER FUNCTION public.retention_finish_batch(uuid,text[],boolean) OWNER TO postgres;
ALTER FUNCTION public.retention_work(boolean,uuid) OWNER TO postgres;
ALTER FUNCTION public.admin_retention_status() OWNER TO postgres;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('fd97fe312e3ee9903c2dda181568412264910f3ed748dd0a9730d090c2de68ae',1797251492601);
COMMIT;
SELECT (SELECT count(*) FROM drizzle.__drizzle_migrations) journal_rows,(SELECT value FROM public.engine_settings WHERE key='retention.purge_enabled') purge_enabled;
