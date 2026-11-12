-- REVIEW ONLY: do not apply. Additive companion keeps new signature fields
-- private without changing existing baa_agreements SELECT grants or RLS.
CREATE TABLE public.baa_acceptance_details (
  agreement_id uuid PRIMARY KEY REFERENCES public.baa_agreements(id) ON DELETE RESTRICT,
  text_sha256 text NOT NULL CHECK (text_sha256 ~ '^[a-f0-9]{64}$'),
  client_entity_name text NOT NULL CHECK (length(btrim(client_entity_name)) BETWEEN 1 AND 300),
  client_address text NOT NULL CHECK (length(btrim(client_address)) BETWEEN 1 AND 1000),
  client_npi_tin text NOT NULL CHECK (client_npi_tin ~ '^[0-9]{9,10}$'),
  client_signature text NOT NULL CHECK (length(client_signature) BETWEEN 4 AND 304),
  signer_email text NOT NULL CHECK (length(signer_email) BETWEEN 3 AND 320),
  authority_confirmed boolean NOT NULL CHECK (authority_confirmed),
  pdf_sha256 text CHECK (pdf_sha256 ~ '^[a-f0-9]{64}$')
);
REVOKE ALL ON public.baa_acceptance_details FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.baa_acceptance_details TO service_role;
ALTER TABLE public.baa_acceptance_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY baa_acceptance_details_service ON public.baa_acceptance_details
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION public.baa_acceptance_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.baa_version = '2026-11-10' THEN
    IF NEW.signed_at IS NULL OR NEW.signed_ip IS NULL OR
       NOT EXISTS (SELECT 1 FROM public.baa_acceptance_details d
         WHERE d.agreement_id = NEW.id
           AND d.client_signature = '/s/ ' || NEW.signer_name) THEN
      RAISE EXCEPTION 'BAA_ACCEPTANCE_INCOMPLETE' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.baa_acceptance_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_acceptance_guard() TO service_role;
CREATE CONSTRAINT TRIGGER baa_acceptance_complete
  AFTER INSERT OR UPDATE ON public.baa_agreements
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION public.baa_acceptance_guard();

-- Called only by the authenticated signing handler AFTER live session,
-- practice-owner/tenant, account-email, version/hash and trusted-IP checks.
CREATE FUNCTION public.baa_accept_v20261110(
  p_org uuid, p_actor uuid, p_entity text, p_address text, p_npi_tin text,
  p_signer text, p_title text, p_email text, p_hash text, p_ip inet, p_agree boolean
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_npi_tin text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  v_npi_tin := regexp_replace(coalesce(p_npi_tin,''), '[[:space:]-]', '', 'g');
  IF p_agree IS DISTINCT FROM true OR p_ip IS NULL OR
     coalesce(length(btrim(p_entity)),0) NOT BETWEEN 1 AND 300 OR
     coalesce(length(btrim(p_address)),0) NOT BETWEEN 1 AND 1000 OR
     coalesce(length(btrim(p_signer)),0) NOT BETWEEN 1 AND 300 OR
     coalesce(length(btrim(p_title)),0) NOT BETWEEN 1 AND 200 OR
     v_npi_tin !~ '^[0-9]{9,10}$' OR
     coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' OR
     coalesce(length(p_email),0) NOT BETWEEN 3 AND 320 THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles
      WHERE id = p_actor AND org_id = p_org AND role = 'practice_owner'
        AND deactivated_at IS NULL) OR
     NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_actor AND email = p_email)
  THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  -- Row lock prevents duplicate acceptance across simultaneous requests.
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BAA_ORG_NOT_FOUND'; END IF;
  IF EXISTS (SELECT 1 FROM public.baa_agreements
      WHERE org_id = p_org AND baa_version = '2026-11-10') THEN
    RAISE EXCEPTION 'BAA_ALREADY_ACCEPTED';
  END IF;
  INSERT INTO public.baa_agreements
    (org_id,baa_version,signer_id,signer_name,signer_title,signed_ip,signed_at)
  VALUES (p_org,'2026-11-10',p_actor,btrim(p_signer),btrim(p_title),p_ip,clock_timestamp())
  RETURNING id INTO v_id;
  INSERT INTO public.baa_acceptance_details
    (agreement_id,text_sha256,client_entity_name,client_address,client_npi_tin,
     client_signature,signer_email,authority_confirmed)
  VALUES (v_id,p_hash,btrim(p_entity),btrim(p_address),v_npi_tin,
          '/s/ ' || btrim(p_signer),p_email,true);
  UPDATE public.organizations SET lead_status = 'baa_signed'
    WHERE id = p_org AND (lead_status IS NULL OR btrim(lead_status) IN ('', 'signed_up'));
  INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id,ip)
  VALUES(p_actor,p_org,'sign_baa','baa_agreements',v_id,p_ip);
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)
  TO service_role;

CREATE OR REPLACE FUNCTION public.has_signed_baa() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.baa_agreements a
    WHERE a.org_id = public.my_org_id() AND a.baa_version = '2026-11-10'
      AND a.signed_at IS NOT NULL AND a.signed_ip IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.baa_acceptance_details d
                  WHERE d.agreement_id = a.id));
$$;
-- Existing helper owner/grants preserved: postgres, authenticated, service_role.

-- Backstop for connector/service insertion paths that bypass has_signed_baa().
CREATE FUNCTION public.baa_current_upload_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.baa_agreements a
      JOIN public.baa_acceptance_details d ON d.agreement_id = a.id
      WHERE a.org_id = NEW.org_id AND a.baa_version = '2026-11-10'
        AND a.signed_at IS NOT NULL AND a.signed_ip IS NOT NULL) THEN
    RAISE EXCEPTION 'BAA_CURRENT_VERSION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.baa_current_upload_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_current_upload_guard() TO service_role;
CREATE TRIGGER files_baa_current BEFORE INSERT ON public.files
  FOR EACH ROW EXECUTE FUNCTION public.baa_current_upload_guard();

-- Existing email_on_baa remains nonblocking. App email worker must attach
-- the immutable PDF for data.agreement_id and defer delivery until stored.
-- No real-upload switch changes. No historical acceptance updates.

-- Coordinated rollout only: retire legacy signing when the new handler goes live.
CREATE OR REPLACE FUNCTION public.sign_baa(p_signer_name text, p_signer_title text, p_baa_version text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Please sign the current BAA' USING ERRCODE = 'P0001';
END $$;
-- Preserve existing owner/grants; no caller can create a legacy acceptance.
-- No service-role, TEST or synthetic exception: every files insert requires
-- a current agreement plus its details row. Summit's owner re-accepts after
-- publication; synthetic fixtures provision both records before file inserts.
-- HOLD: await Fiza's backup line before application.