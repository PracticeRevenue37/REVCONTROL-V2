-- Safe undo: keep signer-only PHI-free routing, stored PDFs and audit events.
-- Do not restore the legacy payload containing signer name/time.
REVOKE ALL ON FUNCTION public.baa_record_pdf(uuid,text)
FROM PUBLIC, anon, authenticated, service_role;
-- Roll back worker only to a compatible version that does not send without a PDF.
-- Retain email_on_baa: restoring its old implementation violates the email privacy rule.
