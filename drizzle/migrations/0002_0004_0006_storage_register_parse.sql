drop policy if exists uploads_insert on storage.objects;
drop policy if exists uploads_select on storage.objects;

create policy uploads_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = public.my_org_id()::text
    and public.is_practice_user(public.my_org_id())
    and public.has_signed_baa()
    and lower(name) !~ '\.(exe|bat|cmd|sh|js|msi|dll|ps1|vbs|jar|com|scr)$'
  );

create policy uploads_select on storage.objects for select to authenticated
  using (
    bucket_id = 'uploads'
    and public.can_see_phi(((storage.foldername(name))[1])::uuid)
  );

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

create unique index if not exists claims_org_claimno_dos_uq on claims (org_id, claim_number, dos);
create unique index if not exists claim_lines_claim_line_uq on claim_lines (claim_id, line_no);
create unique index if not exists remits_claim_line_uq      on remits (claim_line_id);
create unique index if not exists denials_claim_line_uq     on denials (claim_line_id);
create unique index if not exists payers_org_name_uq        on payers (org_id, lower(name));
create unique index if not exists ar_snap_uq                on ar_snapshots (org_id, as_of, payer_id, bucket);

alter table claims add column if not exists claim_created date;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;