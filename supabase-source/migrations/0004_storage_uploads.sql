-- =====================================================================
-- Migration 0004: private file storage + upload registration
-- (PRD 5 "File storage", 7, 13.2 Storage, Journey A step 7)
--
-- * Private bucket "uploads", one folder per org:  <org_id>/<file>
-- * Upload allowed ONLY if: practice user of that org AND BAA signed
-- * Read allowed for members who may see PHI (not sales)
-- * register_file(): creates the files row after upload, updates
--   lead_status to 'data_uploaded' on first file, writes audit_log
-- Free plan note: bucket limit set to 50 MB (Free plan global max).
-- PRD target is 200 MB -> raise on a paid plan.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values ('uploads', 'uploads', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- ---------- storage policies ----------------------------------------
-- (drop first so this file can be re-run safely)
drop policy if exists uploads_insert on storage.objects;
drop policy if exists uploads_select on storage.objects;

create policy uploads_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = public.my_org_id()::text
    and public.is_practice_user(public.my_org_id())
    and public.has_signed_baa()
    -- block executables / scripts by extension
    and lower(name) !~ '\.(exe|bat|cmd|sh|js|msi|dll|ps1|vbs|jar|com|scr)$'
  );

create policy uploads_select on storage.objects for select to authenticated
  using (
    bucket_id = 'uploads'
    and public.can_see_phi(((storage.foldername(name))[1])::uuid)
  );

-- ---------- register an uploaded file --------------------------------
create or replace function public.register_file(
  p_storage_path text,
  p_original_name text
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

  select not exists (select 1 from files where org_id = v_org) into v_first;

  insert into files (org_id, uploaded_by, storage_path, original_name, status)
  values (v_org, auth.uid(), p_storage_path, p_original_name, 'uploaded')
  returning id into v_id;

  if v_first then
    update organizations set lead_status = 'data_uploaded'
    where id = v_org and lead_status in ('signed_up', 'baa_signed');
  end if;

  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), v_org, 'upload_file', 'files', v_id);

  return v_id;
end $$;

revoke all on function public.register_file(text, text) from public, anon;
grant execute on function public.register_file(text, text) to authenticated;
