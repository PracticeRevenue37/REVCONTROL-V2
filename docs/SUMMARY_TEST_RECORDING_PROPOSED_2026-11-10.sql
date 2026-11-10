-- UNAPPLIED: standalone proposal; does not apply Aliza's held QA package.
-- Requires separate backup confirmation and SQL go. No active prompts change.
BEGIN;
CREATE TABLE public.summary_prompt_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_version_id uuid NOT NULL REFERENCES public.prompt_versions(id),
  prompt_fingerprint text NOT NULL,
  working_key boolean NOT NULL,
  checked_cases integer NOT NULL CHECK (checked_cases > 0),
  failed_cases integer NOT NULL CHECK (failed_cases BETWEEN 0 AND checked_cases),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.summary_prompt_tests TO authenticated;
GRANT ALL ON public.summary_prompt_tests TO service_role;
ALTER TABLE public.summary_prompt_tests ENABLE ROW LEVEL SECURITY;
CREATE POLICY summary_tests_admin_read ON public.summary_prompt_tests
  FOR SELECT TO authenticated USING (public.is_admin() AND public.security_session_valid());

CREATE FUNCTION public.record_summary_prompt_test(p_prompt uuid, p_fingerprint text, p_working_key boolean, p_checked integer, p_failed integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.prompt_versions WHERE id=p_prompt AND task='narrative'
    AND public.qa_prompt_fingerprint(body,model)=p_fingerprint) THEN
    RAISE EXCEPTION 'SUMMARY_SNAPSHOT_MISMATCH' USING errcode='22023';
  END IF;
  INSERT INTO public.summary_prompt_tests(prompt_version_id,prompt_fingerprint,working_key,checked_cases,failed_cases)
    VALUES(p_prompt,p_fingerprint,p_working_key,p_checked,p_failed) RETURNING id INTO v_id;
  INSERT INTO public.audit_log(action,entity,entity_id)
    VALUES('summary_prompt_test_recorded','summary_prompt_tests',v_id);
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.record_summary_prompt_test(uuid,text,boolean,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_summary_prompt_test(uuid,text,boolean,integer,integer) TO service_role;
COMMIT;
-- Post-apply: admin SELECT succeeds; practice/anon cannot read; no browser role can
-- INSERT or attest via the function; wrong fingerprints fail; existing prompts identical.
-- No rows are inserted by this proposal. Trusted caller must run the test first.