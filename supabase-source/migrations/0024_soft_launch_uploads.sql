-- Soft launch: "Accept real uploads" switch (default Off) and admin new-signup notices.
create or replace function public.uploads_open() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value from engine_settings where key = 'uploads.accept_real') = 'true'::jsonb, false)
$$;
revoke execute on function public.uploads_open() from public, anon;
grant execute on function public.uploads_open() to authenticated, service_role;

create or replace function public.register_file(p_storage_path text, p_original_name text, p_report_type text DEFAULT NULL::text, p_size_bytes bigint DEFAULT NULL::bigint)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare v_org uuid := public.my_org_id(); v_id uuid; v_first boolean;
begin
  if v_org is null or not public.is_practice_user(v_org) then
    raise exception 'Only practice users can upload files';
  end if;
  if not public.has_signed_baa() then
    raise exception 'Please sign the BAA before uploading any files';
  end if;
  if not public.uploads_open() then
    raise exception 'Uploads open soon — our team will contact you to schedule your audit.';
  end if;
  if split_part(p_storage_path, '/', 1) <> v_org::text then
    raise exception 'Invalid storage path';
  end if;
  if p_size_bytes is not null and p_size_bytes > 200 * 1024 * 1024 then
    raise exception 'Files over 200 MB are not accepted';
  end if;
  if p_report_type is not null and p_report_type not in
     ('auto','payment_detail','charge_detail','ar_aging','denial_report','fee_schedule','staff_roster',
      'cpt_frequency','835','837P','unknown') then
    raise exception 'Unknown report type: %', p_report_type;
  end if;
  select not exists (select 1 from files where org_id = v_org) into v_first;
  insert into files (org_id, uploaded_by, storage_path, original_name, detected_type, status, size_bytes)
  values (v_org, auth.uid(), p_storage_path, p_original_name,
          case when p_report_type in ('auto', 'unknown') then null else p_report_type end, 'uploaded', p_size_bytes)
  returning id into v_id;
  if v_first then
    update organizations set lead_status = 'data_uploaded'
    where id = v_org and lead_status in ('signed_up', 'baa_signed');
  end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), v_org, 'upload_file', 'files', v_id);
  return v_id;
end $function$;

drop policy if exists uploads_insert on storage.objects;
create policy uploads_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'uploads' and (storage.foldername(name))[1] = (public.my_org_id())::text
  and public.is_practice_user(public.my_org_id()) and public.has_signed_baa() and public.uploads_open()
  and lower(name) !~ '\.(exe|bat|cmd|sh|js|msi|dll|ps1|vbs|jar|com|scr)$');

create or replace function public.email_on_profile() returns trigger
language plpgsql security definer set search_path = public as $function$
declare v_admin text;
begin
  if new.role = 'practice_owner' then
    perform public.queue_email(new.org_id, 'welcome', '{"path": "/app/onboarding"}', 'welcome:' || new.id,
                               (select email from auth.users where id = new.id));
    for v_admin in select a from public.admin_emails() a loop
      perform public.queue_email(new.org_id, 'admin_new_signup', '{}', 'admin_signup:' || new.id || ':' || v_admin, v_admin);
    end loop;
  end if;
  return new;
end $function$;
