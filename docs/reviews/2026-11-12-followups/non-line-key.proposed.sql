-- REVIEW ONLY. No amounts/engine SQL changed; helper is not connected to sync yet.
-- Aged A/R is practice-wide (verified engine_ar), not an unidentified provider.
CREATE OR REPLACE FUNCTION public.recovery_non_line_identity(p_org uuid,p_engine text,p_category text,p_provider uuid,p_npi text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
BEGIN
 IF p_org IS NULL THEN RAISE EXCEPTION 'RECOVERY_IDENTITY_REQUIRED'; END IF;
 IF p_engine='ar' AND p_category='aged_ar' THEN
  IF p_provider IS NOT NULL THEN RAISE EXCEPTION 'RECOVERY_SCOPE_MISMATCH'; END IF;
  RETURN jsonb_build_array(p_org,p_engine,p_category,'practice-wide')::text;
 END IF;
 IF p_provider IS NULL THEN RAISE EXCEPTION 'RECOVERY_PROVIDER_IDENTITY_REQUIRED'; END IF;
 -- A missing NPI uses stable provider row ID, never name matching across reimports.
 -- Even present NPI does not merge two provider rows without separately approved mapping.
 RETURN jsonb_build_array(p_org,p_engine,p_category,'provider',p_provider)::text;
END $$;
REVOKE ALL ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) TO service_role;
-- p_npi reserved for validation/mapping review, not identity guessing. No production invocation.
