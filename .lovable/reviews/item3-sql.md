# Item 3 — complete SQL review

**Not applied.** Take a fresh backup before approving this block. It creates server-only rejection events and patient aging snapshots, enables the master switch for Test organizations only, and appends optional checklist items. Real organizations always fail the server gate, even if the master switch is ON. Existing checks, dollar totals, RLS and saved reports are unchanged.

**Calculation limits:** 999 acknowledgements count transactions, not claims; rejection rate is unavailable without submission evidence or complete claim links. Dates without times use calendar-day precision. Top patient balances are ranked with identities withheld; patient names and free-text reasons are never stored. SQL only attaches to newly generated reports, not retained versions.

**Undo:** the commented final portion disables the switch and restores the exact prior upload registration/checklist functions; it retains new tables/evidence for safety. Run undo only after separate approval, never together with apply.

```sql
-- Proposed 0185. NOT APPLIED. Backup + explicit approval required.
-- Test organizations only. Existing engines, RLS, totals and Summit golden are untouched.
CREATE OR REPLACE FUNCTION public.supplemental_audit_enabled(p_org uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' AND NOT (public.security_session_valid() AND (public.is_member(p_org) OR public.is_admin())) THEN
  RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501';
 END IF;
 RETURN EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=p_org AND o.is_test)
    AND EXISTS(SELECT 1 FROM public.feature_flags f WHERE f.flag='supplemental_audit' AND f.enabled);
END $$;
REVOKE ALL ON FUNCTION public.supplemental_audit_enabled(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.supplemental_audit_enabled(uuid) TO authenticated,service_role;

CREATE TABLE public.rejection_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL REFERENCES public.organizations(id),
 source_file_id uuid NOT NULL REFERENCES public.files(id) ON DELETE CASCADE, source_row integer NOT NULL CHECK(source_row>0),
 claim_id uuid REFERENCES public.claims(id) ON DELETE SET NULL, claim_key_hash text NOT NULL CHECK(claim_key_hash ~ '^[0-9a-f]{64}$'),
 scope text NOT NULL CHECK(scope IN ('claim','transaction')), status text NOT NULL CHECK(status IN ('rejected','accepted','fixed','open')),
 rejection_code text NOT NULL CHECK(length(rejection_code) BETWEEN 1 AND 40),
 reason_category text NOT NULL CHECK(reason_category IN ('Duplicate submission','Eligibility or subscriber information','Provider identification','Diagnosis information','Procedure or modifier information','Missing or invalid claim information','Transaction syntax or implementation error','Claim rejected before adjudication')),
 submitted_at timestamptz, rejected_at timestamptz, resubmitted_at timestamptz, reported_days numeric CHECK(reported_days>=0),
 UNIQUE(org_id,source_file_id,source_row)
);
GRANT ALL ON public.rejection_events TO service_role;
REVOKE ALL ON public.rejection_events FROM PUBLIC,anon,authenticated;
ALTER TABLE public.rejection_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY rejection_worker ON public.rejection_events FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE INDEX rejection_events_org_key ON public.rejection_events(org_id,claim_key_hash);
CREATE INDEX rejection_events_source ON public.rejection_events(source_file_id);
CREATE INDEX rejection_events_claim ON public.rejection_events(claim_id);

CREATE TABLE public.patient_ar_snapshots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL REFERENCES public.organizations(id),
 source_file_id uuid NOT NULL REFERENCES public.files(id) ON DELETE CASCADE, as_of date NOT NULL,
 patient_hash text NOT NULL CHECK(patient_hash ~ '^[0-9a-f]{64}$'),
 bucket text NOT NULL CHECK(bucket IN ('0-30','31-60','61-90','91-120','120+')), balance numeric(14,2) NOT NULL CHECK(balance>=0),
 UNIQUE(org_id,source_file_id,as_of,patient_hash,bucket)
);
GRANT ALL ON public.patient_ar_snapshots TO service_role;
REVOKE ALL ON public.patient_ar_snapshots FROM PUBLIC,anon,authenticated;
ALTER TABLE public.patient_ar_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY patient_ar_worker ON public.patient_ar_snapshots FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE INDEX patient_ar_org_date ON public.patient_ar_snapshots(org_id,as_of DESC);
CREATE INDEX patient_ar_source ON public.patient_ar_snapshots(source_file_id);

CREATE FUNCTION public.supplemental_input_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT public.supplemental_audit_enabled(NEW.org_id) THEN RAISE EXCEPTION 'Supplemental audit is not enabled for this practice'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.files f WHERE f.id=NEW.source_file_id AND f.org_id=NEW.org_id) THEN RAISE EXCEPTION 'Invalid source file'; END IF;
 IF TG_TABLE_NAME='rejection_events' THEN
  IF NEW.claim_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.claims c WHERE c.id=NEW.claim_id AND c.org_id=NEW.org_id) THEN RAISE EXCEPTION 'Invalid claim'; END IF;
  IF NEW.resubmitted_at < NEW.rejected_at THEN RAISE EXCEPTION 'Resubmission cannot precede rejection'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.supplemental_input_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rejection_input_guard BEFORE INSERT OR UPDATE ON public.rejection_events FOR EACH ROW EXECUTE FUNCTION public.supplemental_input_guard();
CREATE TRIGGER patient_ar_input_guard BEFORE INSERT OR UPDATE ON public.patient_ar_snapshots FOR EACH ROW EXECUTE FUNCTION public.supplemental_input_guard();

CREATE FUNCTION public.build_supplemental_audit(p_run uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.audit_runs; rej jsonb; pat jsonb; at_time timestamptz; adj bigint;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM public.audit_runs WHERE id=p_run;
 IF r.id IS NULL OR NOT public.supplemental_audit_enabled(r.org_id) THEN RETURN NULL; END IF;
 at_time:=coalesce(r.finished_at,now());
 WITH events AS (
  SELECT e.*,f.created_at,coalesce(e.resubmitted_at,e.rejected_at,e.submitted_at,f.created_at) event_at,
    e.claim_key_hash k
  FROM public.rejection_events e JOIN public.files f ON f.id=e.source_file_id AND f.org_id=e.org_id
  WHERE e.org_id=r.org_id AND f.status='parsed'
    AND coalesce(e.submitted_at,e.rejected_at,f.created_at)::date BETWEEN r.period_start AND r.period_end
 ), last_event AS (
  SELECT DISTINCT ON(k) * FROM events WHERE scope='claim' ORDER BY k,event_at DESC,created_at DESC,source_row DESC
 ), rejected AS (
  SELECT DISTINCT ON(k) * FROM events WHERE scope='claim' AND status IN ('rejected','open','fixed')
  ORDER BY k,event_at DESC,created_at DESC,source_row DESC
 ), cohort AS (
  SELECT x.k,x.rejection_code,x.reason_category,
   l.status IN ('fixed','accepted') fixed,
   CASE WHEN l.status IN ('fixed','accepted') THEN coalesce(l.reported_days,extract(epoch FROM (l.resubmitted_at-x.rejected_at))/86400)
        ELSE coalesce(extract(epoch FROM (at_time-x.rejected_at))/86400,l.reported_days+greatest(extract(epoch FROM (at_time-l.created_at))/86400,0)) END days
  FROM rejected x JOIN last_event l USING(k)
 ), submitted AS (
  SELECT count(*) n FROM public.claims WHERE org_id=r.org_id AND dos BETWEEN r.period_start AND r.period_end
 ), reasons AS (
  SELECT rejection_code code,reason_category reason,count(*) claims FROM cohort GROUP BY 1,2 ORDER BY count(*) DESC,rejection_code LIMIT 10
 )
 SELECT jsonb_build_object('status',CASE WHEN EXISTS(SELECT 1 FROM events) THEN 'ok' ELSE 'no_data' END,
  'submitted_claims',CASE WHEN (SELECT n FROM submitted)>0 THEN (SELECT n FROM submitted) ELSE (SELECT count(*) FROM last_event) END,'rejected_claims',(SELECT count(*) FROM cohort),
  'rejection_rate_pct',CASE WHEN (SELECT n FROM submitted)>0 AND NOT EXISTS(SELECT 1 FROM last_event WHERE claim_id IS NULL) AND EXISTS(SELECT 1 FROM last_event) THEN round(100.0*(SELECT count(*) FROM cohort)/nullif((SELECT n FROM submitted),0),2)
    WHEN (SELECT n FROM submitted)=0 AND EXISTS(SELECT 1 FROM last_event WHERE status='accepted') THEN round(100.0*(SELECT count(*) FROM cohort)/nullif((SELECT count(*) FROM last_event),0),2) ELSE NULL END,
  'average_days_to_fix',(SELECT round(avg(days),2) FROM cohort WHERE fixed AND days>=0),
  'open',(SELECT count(*) FROM cohort WHERE NOT fixed),'open_over_48h',(SELECT count(*) FROM cohort WHERE NOT fixed AND days>2),
  'fixed_over_48h',(SELECT count(*) FROM cohort WHERE fixed AND days>2),'timing_unknown',(SELECT count(*) FROM cohort WHERE days IS NULL OR days<0),
  'rejected_transactions',(SELECT count(*) FROM (SELECT DISTINCT ON(claim_key_hash) status FROM events WHERE scope='transaction' ORDER BY claim_key_hash,event_at DESC,created_at DESC,source_row DESC) tx WHERE status='rejected'),
  'denominator','Unique submitted claims in the audit period, or a full accepted/rejected acknowledgement cohort. Rate unavailable when submission evidence or claim links are incomplete; 999 transactions excluded.',
  'top_reasons',coalesce((SELECT jsonb_agg(to_jsonb(reasons)) FROM reasons),'[]'::jsonb)) INTO rej;
 WITH available AS (
  SELECT p.*,f.created_at FROM public.patient_ar_snapshots p JOIN public.files f ON f.id=p.source_file_id AND f.org_id=p.org_id
  WHERE p.org_id=r.org_id AND f.status='parsed' AND p.as_of<=at_time::date
 ), latest AS (
  SELECT DISTINCT ON(patient_hash,bucket) * FROM available WHERE as_of=(SELECT max(as_of) FROM available)
  ORDER BY patient_hash,bucket,created_at DESC,source_file_id DESC
 ), buckets AS (SELECT bucket,sum(balance) balance FROM latest GROUP BY bucket), accounts AS (
  SELECT patient_hash,sum(balance) balance,coalesce(sum(balance) FILTER(WHERE bucket IN ('91-120','120+')),0) over_90,
  coalesce(sum(balance) FILTER(WHERE bucket='120+'),0) over_120 FROM latest GROUP BY patient_hash
 ), top_accounts AS (
  SELECT row_number() OVER(ORDER BY balance DESC,patient_hash) rank,balance,over_90,over_120 FROM accounts ORDER BY balance DESC,patient_hash LIMIT 10
 )
 SELECT jsonb_build_object('status',CASE WHEN EXISTS(SELECT 1 FROM latest) THEN 'ok' ELSE 'no_data' END,
  'as_of',(SELECT max(as_of) FROM latest),'total',coalesce((SELECT sum(balance) FROM latest),0),
  'over_90_pct',round(100.0*coalesce((SELECT sum(balance) FROM latest WHERE bucket IN ('91-120','120+')),0)/nullif((SELECT sum(balance) FROM latest),0),2),
  'over_120_pct',round(100.0*coalesce((SELECT sum(balance) FROM latest WHERE bucket='120+'),0)/nullif((SELECT sum(balance) FROM latest),0),2),
  'buckets',(SELECT jsonb_agg(jsonb_build_object('bucket',v.bucket,'balance',coalesce(b.balance,0)) ORDER BY v.ord) FROM (VALUES('0-30',1),('31-60',2),('61-90',3),('91-120',4),('120+',5)) v(bucket,ord) LEFT JOIN buckets b USING(bucket)),
  'top_balances',coalesce((SELECT jsonb_agg(to_jsonb(top_accounts)) FROM top_accounts),'[]'::jsonb)) INTO pat;
 SELECT count(*) INTO adj FROM public.remits m JOIN public.claim_lines cl ON cl.id=m.claim_line_id JOIN public.claims c ON c.id=cl.claim_id
 WHERE m.org_id=r.org_id AND c.dos BETWEEN r.period_start AND r.period_end AND (jsonb_array_length(coalesce(m.adjustments,'[]'::jsonb))>0 OR coalesce(m.adjustment_amount,0)<>0);
 RETURN jsonb_build_object('as_of',at_time,'rejections',rej,'patient_ar',pat,'adjustments',jsonb_build_object('status',CASE WHEN adj>0 THEN 'ok' ELSE 'no_data' END,'records',adj));
END $$;
REVOKE ALL ON FUNCTION public.build_supplemental_audit(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.build_supplemental_audit(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.register_file(p_storage_path text, p_original_name text, p_report_type text DEFAULT NULL::text, p_size_bytes bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid := public.my_org_id(); v_id uuid; v_first boolean; b upload_batches; l record;
begin
  if v_org is null or not public.is_practice_user(v_org) then raise exception 'Only practice users can upload files'; end if;
  if not public.has_signed_baa() then raise exception 'Please sign the BAA before uploading any files'; end if;
  if not public.uploads_open() then raise exception 'Uploads open soon — our team will contact you to schedule your audit.'; end if;
  if split_part(p_storage_path, '/', 1) <> v_org::text then raise exception 'Invalid storage path'; end if;
  if p_size_bytes is null or p_size_bytes < 0 or p_size_bytes > 50 * 1024 * 1024 then raise exception 'Files over 50 MB are not accepted'; end if;
  if p_report_type is not null and p_report_type not in
     ('auto','payment_detail','charge_detail','charge_payment','ar_aging','denial_report','fee_schedule','staff_roster',
      'cpt_frequency','835','837P','unknown','999','277CA','rejection_report','patient_ar') then
    raise exception 'Unknown report type: %', p_report_type;
  end if;
  IF p_report_type IN ('999','277CA','rejection_report','patient_ar') AND NOT public.supplemental_audit_enabled(v_org) THEN RAISE EXCEPTION 'Supplemental audit is not enabled for this practice'; END IF;
  select * into b from upload_batches where id::text = split_part(p_storage_path, '/', 2) and org_id = v_org for update;
  if not found or b.closes_at <= now() then raise exception 'This upload has expired. Please start the upload again.'; end if;
  if b.registered_files >= b.planned_files or b.registered_bytes + p_size_bytes > b.planned_bytes then
    raise exception 'This upload is larger than planned. Please start the upload again.'; end if;
  select * into l from public.upload_limits(v_org);
  if l.used_today + l.reserved > l.max_daily_files then raise exception 'Daily upload limit reached — try again tomorrow or contact support'; end if;
  update upload_batches set registered_files = registered_files + 1, registered_bytes = registered_bytes + p_size_bytes where id = b.id;
  select not exists (select 1 from files where org_id = v_org) into v_first;
  insert into files (org_id, uploaded_by, storage_path, original_name, detected_type, status, size_bytes, batch_id)
  values (v_org, auth.uid(), p_storage_path, p_original_name,
          case when p_report_type in ('auto', 'unknown') then null else p_report_type end, 'uploaded', p_size_bytes, b.id)
  returning id into v_id;
  if v_first then
    update organizations set lead_status = 'data_uploaded' where id = v_org and lead_status in ('signed_up', 'baa_signed');
  end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'upload_file', 'files', v_id);
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION public.upload_checklist()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with o as (select public.my_org_id() as id),
  parsed as (select detected_type, count(*) n from files f, o where f.org_id = o.id and f.status = 'parsed' group by 1)
  select jsonb_build_array(
    jsonb_build_object('key','remittance','label','835 remittance files (ERAs) or payment detail report',
      'period','Last 12 months (minimum 6)','unlocks','Denials, underpayments, collections','required',true,
      'types', jsonb_build_array('835','payment_detail','charge_payment'),
      'done', exists (select 1 from parsed where detected_type in ('835','payment_detail','charge_payment'))),
    jsonb_build_object('key','claims','label','837P claim files or charge detail report with CPT, modifiers, ICD-10, provider, DOS',
      'period','Same period','unlocks','NCCI, modifiers, E/M distribution, ICD-10 screen','required',true,
      'types', jsonb_build_array('837P','charge_detail','charge_payment'),
      'done', exists (select 1 from parsed where detected_type in ('837P','charge_detail','charge_payment'))),
    jsonb_build_object('key','ar_aging','label','A/R aging by payer','period','Current','unlocks','Days in A/R, A/R over 90',
      'required',true,'types', jsonb_build_array('ar_aging'),
      'done', exists (select 1 from parsed where detected_type = 'ar_aging')),
    jsonb_build_object('key','denial_report','label','Denial report','period','Same period',
      'unlocks','Denials when 835s are incomplete','required',false,'types', jsonb_build_array('denial_report'),
      'done', exists (select 1 from parsed where detected_type = 'denial_report')),
    jsonb_build_object('key','fee_schedule','label','Payer fee schedules','period','Current contracts',
      'unlocks','Commercial underpayments','required',false,'types', jsonb_build_array('fee_schedule'),
      'done', exists (select 1 from parsed where detected_type = 'fee_schedule')),
    jsonb_build_object('key','staff_roster','label','Staff roster','period','Current',
      'unlocks','Exclusion screening for non-provider staff','required',false,'types', jsonb_build_array('staff_roster'),
      'done', exists (select 1 from parsed where detected_type = 'staff_roster')
              or exists (select 1 from staff_roster s, o where s.org_id = o.id))) || CASE WHEN public.supplemental_audit_enabled(public.my_org_id()) THEN jsonb_build_array(
    jsonb_build_object('key','rejections','label','999 / 277CA files or Rejection report','period','Same period','unlocks','Rejection rate, reasons and 48-hour follow-up','required',false,'types',jsonb_build_array('999','277CA','rejection_report'),'done',exists(select 1 from parsed where detected_type IN ('999','277CA','rejection_report'))),
    jsonb_build_object('key','patient_ar','label','Patient A/R aging','period','Current','unlocks','Patient balances over 90 / 120 days','required',false,'types',jsonb_build_array('patient_ar'),'done',exists(select 1 from parsed where detected_type='patient_ar'))) ELSE '[]'::jsonb END
$function$;

INSERT INTO public.feature_flags(flag,enabled,rollout_percent,organization_allow_list) VALUES('supplemental_audit',true,0,'{}');
INSERT INTO public.audit_log(actor_id,org_id,action,entity) VALUES(NULL,NULL,'enable_test_supplemental_audit','feature_flags');

-- -- UNDO ONLY AFTER SEPARATE APPROVAL. Disables the extension and retains uploaded evidence.
-- 
-- UPDATE public.feature_flags SET enabled=false WHERE flag='supplemental_audit';
-- 
-- CREATE OR REPLACE FUNCTION public.register_file(p_storage_path text, p_original_name text, p_report_type text DEFAULT NULL::text, p_size_bytes bigint DEFAULT NULL::bigint)
--  RETURNS uuid
--  LANGUAGE plpgsql
--  SECURITY DEFINER
--  SET search_path TO 'public'
-- AS $function$
-- declare v_org uuid := public.my_org_id(); v_id uuid; v_first boolean; b upload_batches; l record;
-- begin
--   if v_org is null or not public.is_practice_user(v_org) then raise exception 'Only practice users can upload files'; end if;
--   if not public.has_signed_baa() then raise exception 'Please sign the BAA before uploading any files'; end if;
--   if not public.uploads_open() then raise exception 'Uploads open soon — our team will contact you to schedule your audit.'; end if;
--   if split_part(p_storage_path, '/', 1) <> v_org::text then raise exception 'Invalid storage path'; end if;
--   if p_size_bytes is null or p_size_bytes < 0 or p_size_bytes > 50 * 1024 * 1024 then raise exception 'Files over 50 MB are not accepted'; end if;
--   if p_report_type is not null and p_report_type not in
--      ('auto','payment_detail','charge_detail','charge_payment','ar_aging','denial_report','fee_schedule','staff_roster',
--       'cpt_frequency','835','837P','unknown') then
--     raise exception 'Unknown report type: %', p_report_type;
--   end if;
--   select * into b from upload_batches where id::text = split_part(p_storage_path, '/', 2) and org_id = v_org for update;
--   if not found or b.closes_at <= now() then raise exception 'This upload has expired. Please start the upload again.'; end if;
--   if b.registered_files >= b.planned_files or b.registered_bytes + p_size_bytes > b.planned_bytes then
--     raise exception 'This upload is larger than planned. Please start the upload again.'; end if;
--   select * into l from public.upload_limits(v_org);
--   if l.used_today + l.reserved > l.max_daily_files then raise exception 'Daily upload limit reached — try again tomorrow or contact support'; end if;
--   update upload_batches set registered_files = registered_files + 1, registered_bytes = registered_bytes + p_size_bytes where id = b.id;
--   select not exists (select 1 from files where org_id = v_org) into v_first;
--   insert into files (org_id, uploaded_by, storage_path, original_name, detected_type, status, size_bytes, batch_id)
--   values (v_org, auth.uid(), p_storage_path, p_original_name,
--           case when p_report_type in ('auto', 'unknown') then null else p_report_type end, 'uploaded', p_size_bytes, b.id)
--   returning id into v_id;
--   if v_first then
--     update organizations set lead_status = 'data_uploaded' where id = v_org and lead_status in ('signed_up', 'baa_signed');
--   end if;
--   insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'upload_file', 'files', v_id);
--   return v_id;
-- end $function$;
-- 
-- CREATE OR REPLACE FUNCTION public.upload_checklist()
--  RETURNS jsonb
--  LANGUAGE sql
--  STABLE SECURITY DEFINER
--  SET search_path TO 'public'
-- AS $function$
--   with o as (select public.my_org_id() as id),
--   parsed as (select detected_type, count(*) n from files f, o where f.org_id = o.id and f.status = 'parsed' group by 1)
--   select jsonb_build_array(
--     jsonb_build_object('key','remittance','label','835 remittance files (ERAs) or payment detail report',
--       'period','Last 12 months (minimum 6)','unlocks','Denials, underpayments, collections','required',true,
--       'types', jsonb_build_array('835','payment_detail','charge_payment'),
--       'done', exists (select 1 from parsed where detected_type in ('835','payment_detail','charge_payment'))),
--     jsonb_build_object('key','claims','label','837P claim files or charge detail report with CPT, modifiers, ICD-10, provider, DOS',
--       'period','Same period','unlocks','NCCI, modifiers, E/M distribution, ICD-10 screen','required',true,
--       'types', jsonb_build_array('837P','charge_detail','charge_payment'),
--       'done', exists (select 1 from parsed where detected_type in ('837P','charge_detail','charge_payment'))),
--     jsonb_build_object('key','ar_aging','label','A/R aging by payer','period','Current','unlocks','Days in A/R, A/R over 90',
--       'required',true,'types', jsonb_build_array('ar_aging'),
--       'done', exists (select 1 from parsed where detected_type = 'ar_aging')),
--     jsonb_build_object('key','denial_report','label','Denial report','period','Same period',
--       'unlocks','Denials when 835s are incomplete','required',false,'types', jsonb_build_array('denial_report'),
--       'done', exists (select 1 from parsed where detected_type = 'denial_report')),
--     jsonb_build_object('key','fee_schedule','label','Payer fee schedules','period','Current contracts',
--       'unlocks','Commercial underpayments','required',false,'types', jsonb_build_array('fee_schedule'),
--       'done', exists (select 1 from parsed where detected_type = 'fee_schedule')),
--     jsonb_build_object('key','staff_roster','label','Staff roster','period','Current',
--       'unlocks','Exclusion screening for non-provider staff','required',false,'types', jsonb_build_array('staff_roster'),
--       'done', exists (select 1 from parsed where detected_type = 'staff_roster')
--               or exists (select 1 from staff_roster s, o where s.org_id = o.id)))
-- $function$;
-- 
-- INSERT INTO public.audit_log(actor_id,org_id,action,entity) VALUES(NULL,NULL,'disable_test_supplemental_audit','feature_flags');
```
