-- Restore only after compatible worker rollback. Keep PDFs and audit events.
CREATE OR REPLACE FUNCTION public.email_on_baa()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$;

REVOKE ALL ON FUNCTION public.baa_record_pdf(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
-- Leave the unused helper installed; do not erase signed agreements or copies.
