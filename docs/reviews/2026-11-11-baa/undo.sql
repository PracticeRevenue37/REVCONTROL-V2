-- REVIEW ONLY. Disable new signing UI/handler first. Keep signed records/PDFs.
-- Refresh exact owner/grant/function captures immediately before application.
-- Also restore sign_baa from its fresh application-time capture; the review-time
-- snapshot is sign_baa.before-review.sql (do not assume it remains current).
DROP TRIGGER files_baa_current ON public.files;
DROP TRIGGER baa_acceptance_complete ON public.baa_agreements;
CREATE OR REPLACE FUNCTION public.has_signed_baa() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM baa_agreements WHERE org_id = public.my_org_id());
$$;
ALTER FUNCTION public.has_signed_baa() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.has_signed_baa() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_signed_baa() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.baa_acceptance_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.baa_current_upload_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.baa_acceptance_details FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE public.baa_acceptance_details IS
  'DEPRECATED after BAA rollback; preserve acceptance evidence and signed PDFs; app access revoked.';
-- Data-preserving rollback, NOT exact schema removal. New helper objects stay inert.
-- Review-time legacy definition below MUST be refreshed immediately before applying.
CREATE OR REPLACE FUNCTION public.sign_baa(p_signer_name text, p_signer_title text, p_baa_version text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.my_org_id();
  v_ip inet;
  v_id uuid;
begin
  if v_org is null or not public.is_org_owner(v_org) then
    raise exception 'Only the practice owner can sign the BAA';
  end if;
  if coalesce(trim(p_signer_name), '') = '' then
    raise exception 'Signer name is required';
  end if;
  if coalesce(trim(p_baa_version), '') = '' then
    raise exception 'BAA version is required';
  end if;
  if exists (select 1 from baa_agreements where org_id = v_org and baa_version = p_baa_version) then
    raise exception 'This BAA version is already signed';
  end if;

  begin
    v_ip := trim(split_part(
              coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''),
              ',', 1))::inet;
  exception when others then
    v_ip := null;
  end;

  insert into baa_agreements (org_id, baa_version, signer_id, signer_name, signer_title, signed_ip)
  values (v_org, p_baa_version, auth.uid(), trim(p_signer_name), nullif(trim(p_signer_title), ''), v_ip)
  returning id into v_id;

  update organizations set lead_status = 'baa_signed' where id = v_org;

  insert into audit_log (actor_id, org_id, action, entity, entity_id, ip)
  values (auth.uid(), v_org, 'sign_baa', 'baa_agreements', v_id, v_ip);

  return v_id;
end $function$
;

-- Only if the details table is empty and exact removal is separately approved:
-- DROP FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean);
-- DROP FUNCTION public.baa_acceptance_guard();
-- DROP FUNCTION public.baa_current_upload_guard();
-- DROP TABLE public.baa_acceptance_details;