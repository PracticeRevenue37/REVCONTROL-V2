-- UNDO ONLY AFTER SEPARATE APPROVAL. Disables the extension and retains uploaded evidence.
-- Baselines captured from live pg_get_functiondef on 2026-12-01.

UPDATE public.feature_flags SET enabled=false WHERE flag='supplemental_audit';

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

INSERT INTO public.audit_log(actor_id,org_id,action,entity) VALUES(NULL,NULL,'disable_test_supplemental_audit','feature_flags');
