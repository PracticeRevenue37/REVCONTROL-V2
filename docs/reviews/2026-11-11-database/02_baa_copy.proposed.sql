-- PROPOSED ONLY; one migration transaction, no agreement content or mail sent by this SQL.
-- Worker stores the PDF first, commits this path, then sends the same bytes to the signer.
CREATE OR REPLACE FUNCTION public.baa_record_pdf(p_agreement uuid, p_path text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a public.baa_agreements;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO a FROM public.baa_agreements WHERE id = p_agreement FOR UPDATE;
  IF a.id IS NULL OR a.signed_at IS NULL OR
     p_path IS DISTINCT FROM a.org_id::text || '/baa/' || a.id::text || '.pdf' THEN
    RAISE EXCEPTION 'Invalid agreement PDF path' USING ERRCODE = '22023';
  END IF;
  IF a.pdf_path IS NOT DISTINCT FROM p_path THEN RETURN; END IF;
  UPDATE public.baa_agreements SET pdf_path = p_path WHERE id = a.id;
  INSERT INTO public.audit_log(actor_id, org_id, action, entity, entity_id)
  VALUES(a.signer_id, a.org_id, 'store_baa_pdf', 'baa_agreements', a.id);
END $$;
REVOKE ALL ON FUNCTION public.baa_record_pdf(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_record_pdf(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.email_on_baa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE recipient text;
BEGIN
  SELECT email INTO recipient FROM auth.users WHERE id = NEW.signer_id;
  IF recipient IS NULL OR btrim(recipient) = '' THEN
    RAISE EXCEPTION 'Signer email unavailable' USING ERRCODE = '22023';
  END IF;
  PERFORM public.queue_email(NEW.org_id, 'baa_signed',
    jsonb_build_object('path','/app/baa','agreement_id',NEW.id),
    'baa:' || NEW.id, recipient);
  RETURN NEW;
END $$;
-- Existing trigger and table RLS/ACLs retained. Backfill/email replay is a separately approved operation.
