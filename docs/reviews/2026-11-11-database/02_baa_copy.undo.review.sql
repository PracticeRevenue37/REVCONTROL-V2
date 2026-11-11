-- Compatible worker rollback first; retain PDFs/logs.
CREATE OR REPLACE FUNCTION public.email_on_baa()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.queue_email(new.org_id, 'baa_signed', jsonb_build_object('path', '/app/baa', 'version', new.baa_version,
    'signed_at', new.signed_at, 'signer', new.signer_name), 'baa:' || new.id);
  return new;
end $function$;

REVOKE ALL ON FUNCTION public.baa_record_pdf(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
-- Retain unused helper.
