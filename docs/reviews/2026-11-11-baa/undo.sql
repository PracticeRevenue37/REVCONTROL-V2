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
-- Only if the details table is empty and exact removal is separately approved:
-- DROP FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean);
-- DROP FUNCTION public.baa_acceptance_guard();
-- DROP FUNCTION public.baa_current_upload_guard();
-- DROP TABLE public.baa_acceptance_details;