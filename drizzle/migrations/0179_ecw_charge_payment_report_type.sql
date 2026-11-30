-- Baseline live MD5s verified 2026-11-30:
--   data_quality_report:          7ab784092f22d43ff7784a366aefd217
--   upload_checklist:             37c8b5afe8d3f25f4325318868fabf96
--   register_file:                7ceea7531cde9ce369bd26bb2ff8bc7a
--   delete_file:                  8957231da172b0e2cfa931f716213dc5
--   claim_next_upload_file:       e0de1c4f9fbf3e5310142ec99354d8d0
--   upload_queue_wake_trigger:    46329b1c0cb010e37f0bef64267ba2bc
--   upload_queue_payment_relinks: d0a4d1b14b77a368b20e1e9b54fb801b

CREATE OR REPLACE FUNCTION public.data_quality_report(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb; total bigint; flagged bigint; issues jsonb; blocking text[] := '{}'; unmapped bigint; missing_charge bigint;
BEGIN
  IF NOT public.dq_can_read_summary(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  PERFORM set_config('app.dq_summary_org', p_org::text, true);
  SELECT count(*) INTO total FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE c.org_id = p_org;
  WITH d AS MATERIALIZED (SELECT * FROM public.data_quality_issues(p_org))
  SELECT (SELECT count(DISTINCT line_id) FROM d WHERE issue <> 'payer_unconfirmed'),
         (SELECT count(*) FROM d WHERE issue = 'missing_charge'),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('code', issue, 'count', n) ORDER BY n DESC), '[]'::jsonb)
            FROM (SELECT issue, count(*) n FROM d GROUP BY issue) s)
    INTO flagged, missing_charge, issues;
  SELECT count(*) INTO unmapped FROM files WHERE org_id = p_org AND status = 'needs_mapping';
  IF total = 0 THEN blocking := array_append(blocking, 'no_claim_lines'); END IF;
  IF missing_charge > 0 THEN blocking := array_append(blocking, 'missing_charge'); END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('837P','charge_detail','charge_payment')) THEN
    blocking := array_append(blocking,'missing_claims_file');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('835','payment_detail','charge_payment')) THEN
    blocking := array_append(blocking,'missing_835');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type='ar_aging') THEN
    blocking := array_append(blocking,'missing_ar_aging');
  END IF;
  result := jsonb_build_object('total_lines',total,'passed_lines',total-flagged,
    'score',CASE WHEN total=0 THEN 0 ELSE floor(100.0*(total-flagged)/total)::int END,
    'blocking',cardinality(blocking)>0,'blocking_reasons',to_jsonb(blocking),
    'files_missing_columns',unmapped,'issues',issues,'checked_at',now());
  PERFORM set_config('app.dq_summary_org', '', true);
  RETURN result;
END $function$;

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
              or exists (select 1 from staff_roster s, o where s.org_id = o.id)))
$function$;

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
      'cpt_frequency','835','837P','unknown') then
    raise exception 'Unknown report type: %', p_report_type;
  end if;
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

CREATE OR REPLACE FUNCTION public.delete_file(p_file_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f record;
begin PERFORM public.security_require_step_up();
  select * into f from files where id = p_file_id;
  if f is null or not public.is_practice_user(f.org_id) then raise exception 'File not found'; end if;
  if not (public.is_org_owner(f.org_id) or public.is_admin()) then
    raise exception 'Only the practice owner can delete files';
  end if;
  create temp table if not exists _del_lines (id uuid) on commit drop;
  truncate _del_lines;
  insert into _del_lines select cl.id from claim_lines cl join claims c on c.id = cl.claim_id
   where c.source_file_id = p_file_id
     and not exists (select 1 from sample_encounters s where s.claim_id = c.id);
  if f.detected_type in ('payment_detail', '835', 'charge_payment') then
    delete from denials where claim_line_id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
    update claim_lines set allowed = null, paid = null, carc = null, rarc = null
     where id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
  end if;
  delete from denials where claim_line_id in (select id from _del_lines) or source_file_id = p_file_id;
  delete from ar_snapshots where source_file_id = p_file_id;
  delete from fee_schedules where source_file_id = p_file_id;
  delete from staff_roster where source_file_id = p_file_id;
  delete from remits where source_file_id = p_file_id or claim_line_id in (select id from _del_lines);
  update findings set claim_line_id = null where claim_line_id in (select id from _del_lines);
  delete from claims where source_file_id = p_file_id and not exists
    (select 1 from sample_encounters s where s.claim_id = claims.id);
  delete from cpt_frequency where source_file_id = p_file_id;
  delete from files where id = p_file_id or parent_file_id = p_file_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'delete_file', 'files', p_file_id);
  return f.storage_path;
end $function$;

CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('upload-background-worker',0));
  PERFORM public.upload_fail_overdue();
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN NULL; END IF;
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND status IN ('parsing','quarantined')) THEN RETURN NULL; END IF;
  SELECT f.id INTO v_id FROM files f WHERE f.org_id=p_org AND f.status='uploaded'
    AND f.error IS NULL
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'))
    ORDER BY CASE WHEN f.detected_type IN ('835','payment_detail','denial_report') THEN 2
      WHEN f.detected_type IN ('837P','charge_detail','charge_payment') THEN 1 ELSE 0 END,
      f.created_at,f.id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status='quarantined',validation_status='quarantined',processing_started_at=now() WHERE id=v_id; END IF;
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.upload_queue_wake_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_org uuid;
BEGIN
  IF TG_OP='INSERT' THEN
    IF EXISTS (SELECT 1 FROM new_files f WHERE f.status='uploaded' AND f.error IS NULL
      AND (f.parent_file_id IS NULL OR EXISTS
        (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'))) THEN
      PERFORM public.upload_wake_worker();
    END IF;
  ELSE
    FOR v_org IN SELECT DISTINCT n.org_id FROM new_files n JOIN old_files o USING(id)
      WHERE n.status IS DISTINCT FROM o.status AND n.status IN ('parsed','failed')
        AND n.detected_type IN ('837P','charge_detail','charge_payment') LOOP
      PERFORM public.upload_queue_payment_relinks(v_org);
    END LOOP;
    IF EXISTS (SELECT 1 FROM new_files n JOIN old_files o USING(id)
      WHERE n.status IS DISTINCT FROM o.status AND n.status IN ('uploaded','quarantined','parsed','failed','needs_mapping')) THEN
      PERFORM public.upload_wake_worker();
    END IF;
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.upload_queue_payment_relinks(p_org uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org
    AND status IN ('uploaded','parsing','quarantined')
    AND (detected_type IS NULL OR detected_type IN ('zip','837P','charge_detail','charge_payment'))) THEN RETURN; END IF;
  UPDATE files SET status='uploaded',error=NULL,processing_started_at=NULL WHERE org_id=p_org
    AND detected_type IN ('835','payment_detail','denial_report')
    AND (status='parsed' OR (status='uploaded' AND error->>'message'=
      'Waiting for the charge detail / 837P file. This file will be read automatically after it.'));
END $function$;