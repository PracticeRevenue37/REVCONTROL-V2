# Az report snapshot/access SQL — proposed 0187

**Not applied. No publishing. 0186 remains held.**

This is report-only: Test organizations receive full existing saved report details; real Free restrictions remain. New Test runs retain Data reviewed, the approved 30/45-day no-response summary and masked recoverable-denial appendices. It does not alter engines, totals, source clinical rows or existing RLS. The latest old run has no saved Data reviewed/no-response snapshot; it is not rewritten or reconstructed from mutable rows.

The exact proposed snapshot/timing function bodies were executed in disposable PostgreSQL against anonymous rows parsed from v2: 1,147 claims / 2,022 lines / $252,315 / $102,189.95 / 139=110+29; follow-up 34 / $7,290 +11 rejected-open. Version reuse and unchanged real-org behavior passed, then rolled back. Hosted access/role matrix and a new genuine Preview audit remain unverified. No secret needed.

Fresh backup and explicit SQL go are required. The block includes commented undo, never run automatically.

```sql
-- REVIEW ONLY: NOT APPLIED. 0186 remains held. Fresh backup and explicit SQL go required.
-- No engines, totals, source financial rows, existing policies or historical payloads are changed.
BEGIN;
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.engine_settings WHERE key='uploads.accept_real' AND value='false'::jsonb) THEN RAISE EXCEPTION 'STOP: real uploads are not confirmed OFF'; END IF;
 IF md5(pg_get_functiondef('public.report_locked_for_caller(uuid)'::regprocedure))<>'285fbbc88868c8e1fd0ce248cbdc4ece' OR md5(pg_get_functiondef('public.plan_pre_request()'::regprocedure))<>'d7863b7a58244dc83d2eddb6a44cf7e1' THEN RAISE EXCEPTION 'STOP: report access baseline changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolbypassrls) THEN RAISE EXCEPTION 'STOP: snapshot function owner must have BYPASSRLS'; END IF;
END$$;
CREATE TEMP TABLE az_report_engine_guard ON COMMIT DROP AS SELECT p.oid,md5(pg_get_functiondef(p.oid)) fingerprint FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'engine_%';
CREATE TEMP TABLE az_report_payload_guard ON COMMIT DROP AS SELECT id,md5(payload::text) fingerprint FROM public.reports;
CREATE TEMP TABLE az_report_policy_guard ON COMMIT DROP AS SELECT md5(coalesce(string_agg(p::text,E'\n' ORDER BY p.schemaname,p.tablename,p.policyname),'')) fingerprint FROM pg_policies p;

-- Shared existing server predicate: Test full access; real Free restrictions unchanged.
CREATE OR REPLACE FUNCTION public.report_locked_for_caller(p_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM public.organizations WHERE id=p_org AND is_test)
   THEN false
   WHEN public.is_practice_user(p_org) AND public.org_plan(p_org)='free'
   THEN public.feature_enabled('free_report_trim',p_org) ELSE false END
$function$;

-- Narrow pre-request exception for the existing appendix RPC only; its session, tenant,
-- step-up, publication and logging checks still execute. No other paid feature is enabled.
CREATE OR REPLACE FUNCTION public.plan_pre_request()
RETURNS void LANGUAGE plpgsql STABLE SET search_path=public AS $function$
DECLARE v_path text; v_feature text; v_run uuid; v_org uuid;
BEGIN
 BEGIN
  IF current_user<>'authenticated' THEN RETURN; END IF;
  v_path:=coalesce(current_setting('request.path',true),'');
  SELECT feature_key INTO v_feature FROM plan_features WHERE path_regex IS NOT NULL AND v_path~path_regex LIMIT 1;
  IF v_feature IS NULL THEN RETURN; END IF;
  IF v_feature='report_details' AND v_path~'^/(rpc/)?report_appeal_list$' AND public.security_session_valid() THEN
   v_run:=(coalesce(nullif(current_setting('request.body',true),''),'{}')::jsonb->>'p_run')::uuid;
   SELECT org_id INTO v_org FROM public.audit_runs WHERE id=v_run;
   IF EXISTS(SELECT 1 FROM public.organizations WHERE id=v_org AND is_test) AND public.can_see_phi(v_org) THEN RETURN; END IF;
  END IF;
  IF public.plan_allows(v_feature) THEN RETURN; END IF;
 EXCEPTION WHEN OTHERS THEN
  IF v_feature IS NULL THEN RETURN; END IF;
 END;
 RAISE EXCEPTION 'PLAN_REQUIRED' USING errcode='P0402',hint='Available on a higher plan';
END $function$;

-- Private, calendar-safe report timing helper; no changes to ingestion or engine dates.
CREATE FUNCTION public.report_follow_up_date_0187(p_stamp text,p_created date,p_dos date)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $function$
DECLARE submitted date;
BEGIN
 BEGIN submitted:=substring(p_stamp FROM '^(\d{4}-\d{2}-\d{2})')::date;
 EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN submitted:=NULL; END;
 RETURN greatest(coalesce(submitted,p_created),p_dos);
END $function$;
REVOKE ALL ON FUNCTION public.report_follow_up_date_0187(text,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.report_follow_up_date_0187(text,date,date) TO service_role;

-- Capture numeric-only input counts before the first saved report, outside AI/engine math.
-- Subsequent report versions reuse that run's first snapshot rather than today's inputs.
CREATE FUNCTION public.report_input_snapshot_0187()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE r public.audit_runs; previous jsonb; v_data jsonb; v_response jsonb; v_denials jsonb; normal_days int; medicaid_days int;
BEGIN
 SELECT * INTO r FROM public.audit_runs WHERE id=NEW.run_id AND org_id=NEW.org_id;
 IF r.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=r.org_id AND is_test) THEN RETURN NEW; END IF;
 SELECT payload INTO previous FROM public.reports WHERE run_id=NEW.run_id ORDER BY version DESC LIMIT 1;
 IF previous IS NOT NULL THEN
  IF previous ? 'data_reviewed' THEN NEW.payload:=NEW.payload||jsonb_build_object('data_reviewed',previous->'data_reviewed'); END IF;
  IF previous ? 'no_payer_response' THEN NEW.payload:=NEW.payload||jsonb_build_object('no_payer_response',previous->'no_payer_response'); END IF;
  IF previous ? 'appendix_snapshot' THEN NEW.payload:=NEW.payload||jsonb_build_object('appendix_snapshot',previous->'appendix_snapshot'); END IF;
  RETURN NEW;
 END IF;
 WITH period_claims AS (
  SELECT c.id FROM public.claims c WHERE c.org_id=r.org_id AND c.dos BETWEEN r.period_start AND r.period_end
 ), per_claim AS (
  SELECT c.id,count(cl.id) lines,count(cl.id) FILTER(WHERE EXISTS(SELECT 1 FROM public.denials d WHERE d.claim_line_id=cl.id AND d.org_id=r.org_id)) denied
  FROM period_claims c LEFT JOIN public.claim_lines cl ON cl.claim_id=c.id GROUP BY c.id
 )
 SELECT jsonb_build_object(
  'claims',count(*),'lines',coalesce(sum(lines),0),
  'billed',(SELECT coalesce(sum(cl.charge),0) FROM public.claim_lines cl JOIN period_claims c ON c.id=cl.claim_id),
  'paid',(SELECT coalesce(sum(m.paid),0) FROM public.remits m JOIN public.claim_lines cl ON cl.id=m.claim_line_id JOIN period_claims c ON c.id=cl.claim_id WHERE m.org_id=r.org_id),
  'denied_claims',count(*) FILTER(WHERE denied>0),'fully_denied',count(*) FILTER(WHERE denied>0 AND denied=lines),'partially_denied',count(*) FILTER(WHERE denied>0 AND denied<lines)
 ) INTO v_data FROM per_claim;
 NEW.payload:=NEW.payload||jsonb_build_object('data_reviewed',v_data);
 normal_days:=public.get_setting('report.no_response_days',30)::int;
 medicaid_days:=public.get_setting('report.no_response_medicaid_days',45)::int;
 IF normal_days<0 OR medicaid_days<0 THEN RAISE EXCEPTION 'Invalid report follow-up settings'; END IF;
 WITH events AS (
  SELECT e.*,f.created_at,coalesce(e.accepted_at,e.resubmitted_at,e.rejected_at,e.submitted_at,f.created_at) event_at
  FROM public.rejection_events e JOIN public.files f ON f.id=e.source_file_id AND f.org_id=e.org_id
  WHERE e.org_id=r.org_id AND f.status='parsed'
   AND coalesce(e.submitted_at,e.rejected_at,f.created_at)::date BETWEEN r.period_start AND r.period_end
 ), latest AS (
  SELECT DISTINCT ON(claim_key_hash) claim_key_hash,claim_id,status FROM events WHERE scope='claim'
  ORDER BY claim_key_hash,event_at DESC,created_at DESC,source_row DESC,id DESC
 ), unmatched AS (
  SELECT c.id,c.total_charge,coalesce(py.name,'Unknown payer') payer,
   CASE WHEN py.payer_type IN('medicaid','medicaid_mco') THEN medicaid_days ELSE normal_days END days,
   public.report_follow_up_date_0187(c.submitted_at,c.claim_created,c.dos) follow_up_start
  FROM public.claims c LEFT JOIN public.payers py ON py.id=c.payer_id
  WHERE c.org_id=r.org_id AND c.dos BETWEEN r.period_start AND r.period_end
   AND NOT EXISTS(SELECT 1 FROM public.remits m JOIN public.claim_lines cl ON cl.id=m.claim_line_id WHERE cl.claim_id=c.id AND m.org_id=r.org_id)
   AND NOT EXISTS(SELECT 1 FROM latest e WHERE e.claim_id=c.id AND e.status IN('open','rejected'))
 ), overdue AS (SELECT * FROM unmatched WHERE follow_up_start<=r.period_end-days), payer_rows AS (
  SELECT payer,count(*) claims,sum(total_charge) billed,days follow_up_days FROM overdue GROUP BY payer,days
 )
 SELECT jsonb_build_object('as_of',r.period_end,'claims',(SELECT count(*) FROM overdue),
  'billed',(SELECT coalesce(sum(total_charge),0) FROM overdue),
  'rejected_open',(SELECT count(*) FROM latest WHERE status IN('open','rejected')),
  'by_payer',coalesce((SELECT jsonb_agg(to_jsonb(payer_rows) ORDER BY payer) FROM payer_rows),'[]'::jsonb)
 ) INTO v_response;
 NEW.payload:=NEW.payload||jsonb_build_object('no_payer_response',v_response);
 -- Only recorded recoverable finding line IDs; no new eligibility decision or expected-dollar calculation.
 -- Claim reference is masked before retention. Real Free redaction never emits this field.
 WITH ids AS (
  SELECT DISTINCT i::uuid id FROM public.findings f CROSS JOIN LATERAL jsonb_array_elements_text(f.evidence->'line_ids') i
  WHERE f.run_id=NEW.run_id AND f.org_id=NEW.org_id AND f.engine='denials' AND f.category='recoverable' AND f.status<>'qa_rejected'
 ), rows AS (
  SELECT jsonb_build_object('claim_number','••'||right(c.claim_number,4),'dos',c.dos,'cpt',cl.cpt,
   'modifiers',array_to_string(cl.modifiers,','),'payer',py.name,'billed',cl.charge,
   'allowed',cl.allowed,'paid',cl.paid,'expected',NULL,'variance',NULL,
   'carc',d.carc,'denial_category',d.category,'appeal_deadline',d.appeal_deadline) row
  FROM ids JOIN public.claim_lines cl ON cl.id=ids.id JOIN public.claims c ON c.id=cl.claim_id
  LEFT JOIN public.payers py ON py.id=c.payer_id LEFT JOIN public.denials d ON d.claim_line_id=cl.id AND d.org_id=NEW.org_id
  WHERE c.org_id=NEW.org_id
 )
 SELECT coalesce(jsonb_agg(row ORDER BY row->>'appeal_deadline',row->>'dos',row->>'claim_number',row->>'cpt'),'[]'::jsonb) INTO v_denials FROM rows;
 -- Existing allowance evidence remains unchanged; zero-underpayment appendix is explicitly empty.
 IF NEW.payload->'underpayments'->>'lines'='0' AND NEW.payload->'underpayments'->>'period_usd'='0' THEN
  NEW.payload:=NEW.payload||jsonb_build_object('appendix_snapshot',jsonb_build_object('denials',v_denials,'underpayments','[]'::jsonb));
 END IF;
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.report_input_snapshot_0187() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.report_input_snapshot_0187() TO service_role;
CREATE TRIGGER report_input_snapshot_0187 BEFORE INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.report_input_snapshot_0187();

DO $$BEGIN
 IF EXISTS(SELECT 1 FROM az_report_engine_guard g WHERE md5(pg_get_functiondef(g.oid))<>g.fingerprint) THEN RAISE EXCEPTION 'STOP: engine definition changed'; END IF;
 IF EXISTS(SELECT 1 FROM az_report_payload_guard g JOIN public.reports r USING(id) WHERE md5(r.payload::text)<>g.fingerprint) THEN RAISE EXCEPTION 'STOP: historical report changed'; END IF;
 IF (SELECT md5(coalesce(string_agg(p::text,E'\n' ORDER BY p.schemaname,p.tablename,p.policyname),'')) FROM pg_policies p)<>(SELECT fingerprint FROM az_report_policy_guard) THEN RAISE EXCEPTION 'STOP: existing RLS changed'; END IF;
 IF has_function_privilege('anon','public.report_input_snapshot_0187()','EXECUTE') OR has_function_privilege('authenticated','public.report_input_snapshot_0187()','EXECUTE') THEN RAISE EXCEPTION 'STOP: snapshot helper is exposed'; END IF;
 IF has_function_privilege('anon','public.report_follow_up_date_0187(text,date,date)','EXECUTE') OR has_function_privilege('authenticated','public.report_follow_up_date_0187(text,date,date)','EXECUTE') THEN RAISE EXCEPTION 'STOP: report timing helper is exposed'; END IF;
END$$;
INSERT INTO public.audit_log(actor_id,action,entity) VALUES(auth.uid(),'report_snapshot_setup_0187','schema');
COMMIT;
-- Postcheck: Test and real-Free authenticated owners must call report_for_viewer;
-- assert Test plan_locked absent, real Free plan_locked true, cross-org/anon denied.
-- Start a NEW audit through the ordinary Preview session. Do not rebuild/overwrite an old report.

-- UNDO REVIEW ONLY. Do not run automatically; retains all saved numeric snapshots.
/*
BEGIN;
DROP TRIGGER report_input_snapshot_0187 ON public.reports;
DROP FUNCTION public.report_input_snapshot_0187();
DROP FUNCTION public.report_follow_up_date_0187(text,date,date);
CREATE OR REPLACE FUNCTION public.report_locked_for_caller(p_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 select case when public.is_practice_user(p_org) and public.org_plan(p_org) = 'free' then public.feature_enabled('free_report_trim', p_org) else false end
$function$;
CREATE OR REPLACE FUNCTION public.plan_pre_request()
RETURNS void LANGUAGE plpgsql STABLE SET search_path=public AS $function$
declare v_path text; v_feature text;
begin
 begin
  if current_user <> 'authenticated' then return; end if;
  v_path := coalesce(current_setting('request.path', true), '');
  select feature_key into v_feature from plan_features where path_regex is not null and v_path ~ path_regex limit 1;
  if v_feature is null then return; end if;
  if public.plan_allows(v_feature) then return; end if;
 exception when others then
  if v_feature is null then return; end if;
 end;
 raise exception 'PLAN_REQUIRED' using errcode = 'P0402', hint = 'Available on a higher plan';
end $function$;
INSERT INTO public.audit_log(actor_id,action,entity) VALUES(auth.uid(),'report_snapshot_undo_0187','schema');
COMMIT;
*/

```
