CREATE TABLE public.upload_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid,
  planned_files integer NOT NULL CHECK (planned_files > 0),
  planned_bytes bigint NOT NULL CHECK (planned_bytes >= 0),
  registered_files integer NOT NULL DEFAULT 0,
  registered_bytes bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  closes_at timestamptz NOT NULL DEFAULT now() + interval '1 hour'
);
GRANT SELECT ON public.upload_batches TO authenticated;
GRANT ALL ON public.upload_batches TO service_role;
ALTER TABLE public.upload_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY upload_batches_read ON public.upload_batches FOR SELECT TO authenticated
  USING (public.is_member(org_id) OR public.is_admin());
CREATE INDEX upload_batches_org_idx ON public.upload_batches(org_id, created_at);

-- Admin-set overrides live apart from organizations so practice users can never edit them.
CREATE TABLE public.upload_limit_overrides (
  org_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  max_batch_files integer CHECK (max_batch_files BETWEEN 1 AND 1000),
  max_batch_mb integer CHECK (max_batch_mb BETWEEN 1 AND 5000),
  max_daily_files integer CHECK (max_daily_files BETWEEN 1 AND 5000),
  set_by uuid, set_at timestamptz NOT NULL DEFAULT now(), reason text
);
GRANT SELECT ON public.upload_limit_overrides TO authenticated;
GRANT ALL ON public.upload_limit_overrides TO service_role;
ALTER TABLE public.upload_limit_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY upload_limit_overrides_read ON public.upload_limit_overrides FOR SELECT TO authenticated
  USING (public.is_member(org_id) OR public.is_admin());

ALTER TABLE public.files ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.upload_batches(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS files_batch_idx ON public.files(batch_id);
CREATE INDEX IF NOT EXISTS files_org_created_idx ON public.files(org_id, created_at);

CREATE OR REPLACE FUNCTION public.upload_limits(p_org uuid)
RETURNS TABLE(max_batch_files integer, max_batch_bytes bigint, max_daily_files integer, used_today integer, reserved integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(o.max_batch_files, 100), coalesce(o.max_batch_mb, 500)::bigint * 1024 * 1024, coalesce(o.max_daily_files, 300),
    (SELECT count(*)::int FROM files f WHERE f.org_id = p_org AND f.created_at > now() - interval '24 hours' AND coalesce(f.detected_type, '') <> 'zip'),
    (SELECT coalesce(sum(b.planned_files - b.registered_files), 0)::int FROM upload_batches b WHERE b.org_id = p_org AND b.closes_at > now())
  FROM (SELECT 1) one LEFT JOIN upload_limit_overrides o ON o.org_id = p_org
$$;
REVOKE ALL ON FUNCTION public.upload_limits(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upload_limits(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.start_upload_batch(p_files integer, p_bytes bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org uuid := public.my_org_id(); l record; v_id uuid;
BEGIN
  IF v_org IS NULL OR NOT public.is_practice_user(v_org) THEN RAISE EXCEPTION 'Only practice users can upload files'; END IF;
  IF NOT public.has_signed_baa() THEN RAISE EXCEPTION 'Please sign the BAA before uploading any files'; END IF;
  IF NOT public.uploads_open() THEN RAISE EXCEPTION 'Uploads open soon — our team will contact you to schedule your audit.'; END IF;
  PERFORM 1 FROM organizations WHERE id = v_org FOR UPDATE; -- serialize quota checks per practice
  SELECT * INTO l FROM public.upload_limits(v_org);
  IF p_files IS NULL OR p_files < 1 OR p_files > l.max_batch_files THEN
    RAISE EXCEPTION 'You can upload up to % files at a time. Split the rest into another upload.', l.max_batch_files; END IF;
  IF p_bytes IS NULL OR p_bytes < 0 OR p_bytes > l.max_batch_bytes THEN
    RAISE EXCEPTION 'One upload can be up to % MB in total. Split the rest into another upload.', l.max_batch_bytes / 1024 / 1024; END IF;
  IF l.used_today + l.reserved + p_files > l.max_daily_files THEN
    RAISE EXCEPTION 'Daily upload limit reached — try again tomorrow or contact support'; END IF;
  INSERT INTO upload_batches(org_id, created_by, planned_files, planned_bytes) VALUES (v_org, auth.uid(), p_files, p_bytes) RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.start_upload_batch(integer, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_upload_batch(integer, bigint) TO authenticated;

-- Storage gate: the object must sit in an open batch folder of the caller's practice with room left.
CREATE OR REPLACE FUNCTION public.upload_batch_open(p_org uuid, p_batch text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM upload_batches b WHERE b.id::text = p_batch AND b.org_id = p_org
                 AND b.closes_at > now() AND b.registered_files < b.planned_files)
$$;
REVOKE ALL ON FUNCTION public.upload_batch_open(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upload_batch_open(uuid, text) TO authenticated, service_role;

DROP POLICY IF EXISTS uploads_insert ON storage.objects;
CREATE POLICY uploads_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'uploads' AND (storage.foldername(name))[1] = (public.my_org_id())::text
  AND public.is_practice_user(public.my_org_id()) AND public.has_signed_baa() AND public.uploads_open()
  AND lower(name) !~ '\.(exe|bat|cmd|sh|js|msi|dll|ps1|vbs|jar|com|scr)$'
  AND ((storage.foldername(name))[2] = 'notes' OR public.upload_batch_open(public.my_org_id(), (storage.foldername(name))[2])));

CREATE OR REPLACE FUNCTION public.register_file(p_storage_path text, p_original_name text, p_report_type text DEFAULT NULL::text, p_size_bytes bigint DEFAULT NULL::bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare v_org uuid := public.my_org_id(); v_id uuid; v_first boolean; b upload_batches; l record;
begin
  if v_org is null or not public.is_practice_user(v_org) then raise exception 'Only practice users can upload files'; end if;
  if not public.has_signed_baa() then raise exception 'Please sign the BAA before uploading any files'; end if;
  if not public.uploads_open() then raise exception 'Uploads open soon — our team will contact you to schedule your audit.'; end if;
  if split_part(p_storage_path, '/', 1) <> v_org::text then raise exception 'Invalid storage path'; end if;
  if p_size_bytes is null or p_size_bytes < 0 or p_size_bytes > 50 * 1024 * 1024 then raise exception 'Files over 50 MB are not accepted'; end if;
  if p_report_type is not null and p_report_type not in
     ('auto','payment_detail','charge_detail','ar_aging','denial_report','fee_schedule','staff_roster',
      'cpt_frequency','835','837P','unknown') then
    raise exception 'Unknown report type: %', p_report_type;
  end if;
  select * into b from upload_batches where id::text = split_part(p_storage_path, '/', 2) and org_id = v_org for update;
  if not found or b.closes_at <= now() then raise exception 'This upload has expired. Please start the upload again.'; end if;
  if b.registered_files >= b.planned_files or b.registered_bytes + p_size_bytes > b.planned_bytes then
    raise exception 'This upload is larger than planned. Please start the upload again.'; end if;
  select * into l from public.upload_limits(v_org);
  -- reserved already includes this batch's remaining slot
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

-- ZIP members count toward the daily limit; the whole ZIP is refused if they would exceed it.
CREATE OR REPLACE FUNCTION public.upload_zip_members_allowed(p_file uuid, p_members integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org uuid; l record;
BEGIN
  SELECT org_id INTO v_org FROM files WHERE id = p_file;
  IF v_org IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM organizations WHERE id = v_org FOR UPDATE;
  SELECT * INTO l FROM public.upload_limits(v_org);
  RETURN p_members <= 100 AND l.used_today + l.reserved + p_members <= l.max_daily_files;
END $$;
REVOKE ALL ON FUNCTION public.upload_zip_members_allowed(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upload_zip_members_allowed(uuid, integer) TO service_role;

-- Queue: one file at a time per practice; oldest waiting file first.
CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM 1 FROM organizations WHERE id = p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND status IN ('parsing','quarantined')
             AND coalesce(processing_started_at, created_at) > now() - interval '10 minutes') THEN RETURN NULL; END IF;
  SELECT id INTO v_id FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND status = 'uploaded' AND error IS NULL
    ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status = 'quarantined', validation_status = 'quarantined' WHERE id = v_id; END IF;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.claim_next_upload_file(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_upload_file(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_set_upload_limits(p_org uuid, p_batch_files integer, p_batch_mb integer, p_daily_files integer, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.security_require_step_up();
  PERFORM public.require_admin();
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'Please give a short reason.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM organizations WHERE id = p_org) THEN RAISE EXCEPTION 'Unknown organization'; END IF;
  IF p_batch_files IS NULL AND p_batch_mb IS NULL AND p_daily_files IS NULL THEN
    DELETE FROM upload_limit_overrides WHERE org_id = p_org;
  ELSE
    INSERT INTO upload_limit_overrides(org_id, max_batch_files, max_batch_mb, max_daily_files, set_by, set_at, reason)
    VALUES (p_org, p_batch_files, p_batch_mb, p_daily_files, auth.uid(), now(), left(p_reason, 300))
    ON CONFLICT (org_id) DO UPDATE SET max_batch_files = excluded.max_batch_files, max_batch_mb = excluded.max_batch_mb,
      max_daily_files = excluded.max_daily_files, set_by = excluded.set_by, set_at = excluded.set_at, reason = excluded.reason;
  END IF;
  INSERT INTO audit_log (actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), p_org, 'admin_set_upload_limits:' || coalesce(p_batch_files::text, 'default') || '/' || coalesce(p_batch_mb::text, 'default')
          || '/' || coalesce(p_daily_files::text, 'default'), 'organizations', p_org);
END $$;
REVOKE ALL ON FUNCTION public.admin_set_upload_limits(uuid, integer, integer, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_upload_limits(uuid, integer, integer, integer, text) TO authenticated;