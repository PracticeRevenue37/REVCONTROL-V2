-- =====================================================================
-- Migration 0005: store the user's chosen report type on the files row
-- register_file now takes p_report_type (saved in files.detected_type).
-- The parser (parse-file) may later confirm or correct it.
-- Safe to re-run.
-- =====================================================================

drop function if exists public.register_file(text, text);
drop function if exists public.register_file(text, text, text);

create or replace function public.register_file(
  p_storage_path text,
  p_original_name text,
  p_report_type text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid := public.my_org_id();
  v_id uuid;
  v_first boolean;
begin
  if v_org is null or not public.is_practice_user(v_org) then
    raise exception 'Only practice users can upload files';
  end if;
  if not public.has_signed_baa() then
    raise exception 'Please sign the BAA before uploading any files';
  end if;
  if split_part(p_storage_path, '/', 1) <> v_org::text then
    raise exception 'Invalid storage path';
  end if;
  if p_report_type is not null and p_report_type not in
     ('payment_detail','charge_detail','ar_aging','denial_report','fee_schedule','staff_roster',
      '835','837P','unknown') then
    raise exception 'Unknown report type: %', p_report_type;
  end if;

  select not exists (select 1 from files where org_id = v_org) into v_first;

  insert into files (org_id, uploaded_by, storage_path, original_name, detected_type, status)
  values (v_org, auth.uid(), p_storage_path, p_original_name, p_report_type, 'uploaded')
  returning id into v_id;

  if v_first then
    update organizations set lead_status = 'data_uploaded'
    where id = v_org and lead_status in ('signed_up', 'baa_signed');
  end if;

  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), v_org, 'upload_file', 'files', v_id);

  return v_id;
end $$;

revoke all on function public.register_file(text, text, text) from public, anon;
grant execute on function public.register_file(text, text, text) to authenticated;
