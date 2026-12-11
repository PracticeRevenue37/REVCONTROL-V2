-- 0192 easier onboarding: run ONCE in the Supabase SQL editor (project nqybanhbkwngworihnfb).
-- Everything between BEGIN and COMMIT is one transaction: any STOP or error rolls all of it back.
-- The body is byte-identical to supabase-source/migrations/0192_onboarding_easier.sql (sha256 d5717112eb08a36f2bccf1021666edef5175b6e0a8bb3a0d59018aca05578d71).
BEGIN;

DO $journal_preflight$
BEGIN
  IF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1796636477941 THEN
    RAISE EXCEPTION 'STOP: migration journal does not end at 0191';
  END IF;
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 192 THEN
    RAISE EXCEPTION 'STOP: migration journal does not hold exactly 192 rows';
  END IF;
END $journal_preflight$;

-- 0192: easier onboarding. Additive only: no policy, engine, report or BAA object is changed.
-- Adds: organizations.providers_deferred_at, providers.source/reviewed_at, one partial unique index,
-- defer_providers_step(), add_providers_from_claims(); onboarding_status() changes one line (providers).
DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.engine_settings
    WHERE key = 'uploads.accept_real' AND value = 'false'::jsonb
  ) THEN
    RAISE EXCEPTION 'STOP: real uploads are not confirmed OFF';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.providers
    WHERE npi IS NOT NULL AND active IS NOT FALSE
    GROUP BY org_id, npi HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'STOP: active providers share an NPI within one practice; the unique index would fail';
  END IF;
  IF md5(pg_get_functiondef('public.onboarding_status()'::regprocedure))
     IS DISTINCT FROM 'ceacb48fd6912d88d97c49fad3b05cc8' THEN
    RAISE EXCEPTION 'STOP: onboarding_status baseline changed';
  END IF;
END $preflight$;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS providers_deferred_at timestamptz;

ALTER TABLE public.providers
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE public.providers
  ADD CONSTRAINT providers_source_check CHECK (source IN ('manual', 'claim_file'));

CREATE UNIQUE INDEX IF NOT EXISTS providers_org_npi_active_uniq
  ON public.providers (org_id, npi)
  WHERE npi IS NOT NULL AND active IS NOT FALSE;

-- Practice owner: "Skip - we'll add providers from your claim files".
CREATE OR REPLACE FUNCTION public.defer_providers_step()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_org uuid := public.my_org_id();
BEGIN
  IF v_org IS NULL OR NOT public.security_session_valid() OR NOT public.is_org_owner(v_org) THEN
    RAISE EXCEPTION 'Only the practice owner can change practice setup' USING ERRCODE = '42501';
  END IF;
  UPDATE public.organizations
     SET providers_deferred_at = coalesce(providers_deferred_at, now())
   WHERE id = v_org;
END $function$;

REVOKE ALL ON FUNCTION public.defer_providers_step() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.defer_providers_step() TO authenticated;

-- Upload worker only: add rendering providers found in an 837 file. Insert-only and idempotent.
CREATE OR REPLACE FUNCTION public.add_providers_from_claims(
  p_org uuid, p_rows jsonb, p_facility_npi text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE r record; v_id uuid; v_loc uuid; v_group text; v_allow_test boolean; v_added integer := 0;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_org IS NULL OR p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array'
     OR jsonb_array_length(p_rows) > 500 THEN
    RETURN 0;
  END IF;
  SELECT group_npi INTO v_group FROM public.organizations WHERE id = p_org;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_allow_test := coalesce((SELECT value #>> '{}' FROM public.engine_settings
                             WHERE key = 'providers.allow_test_npi'), 'false') = 'true';
  -- Location: the only location, else the single location whose NPI is the file's service facility.
  SELECT CASE WHEN count(*) = 1 THEN (array_agg(id))[1] END INTO v_loc
    FROM public.locations WHERE org_id = p_org;
  IF v_loc IS NULL AND coalesce(p_facility_npi, '') ~ '^[0-9]{10}$' THEN
    SELECT CASE WHEN count(*) = 1 THEN (array_agg(id))[1] END INTO v_loc
      FROM public.locations WHERE org_id = p_org AND location_npi = p_facility_npi;
  END IF;
  FOR r IN
    SELECT DISTINCT ON (s.npi) s.npi, s.name
      FROM (SELECT btrim(e->>'npi') AS npi,
                   nullif(btrim(left(regexp_replace(coalesce(e->>'name', ''), '[[:cntrl:]]', '', 'g'), 200)), '') AS name
              FROM jsonb_array_elements(p_rows) e
             WHERE jsonb_typeof(e) = 'object') s
     WHERE s.npi ~ '^[0-9]{10}$'
     ORDER BY s.npi, s.name NULLS LAST
  LOOP
    CONTINUE WHEN r.npi IS NOT DISTINCT FROM v_group;
    CONTINUE WHEN NOT (public.npi_check_digit_ok(r.npi) OR (v_allow_test AND public.is_test_npi(r.npi)));
    -- Any existing provider with this NPI (typed or auto-added, active or not) is left untouched.
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.providers WHERE org_id = p_org AND npi = r.npi);
    v_id := NULL;
    INSERT INTO public.providers (org_id, full_name, npi, active, is_billing, source)
    VALUES (p_org, coalesce(r.name, 'Provider (NPI ' || r.npi || ')'), r.npi, true, false, 'claim_file')
    ON CONFLICT (org_id, npi) WHERE npi IS NOT NULL AND active IS NOT FALSE DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      v_added := v_added + 1;
      IF v_loc IS NOT NULL THEN
        INSERT INTO public.provider_locations (provider_id, location_id)
        VALUES (v_id, v_loc) ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  END LOOP;
  RETURN v_added;
END $function$;

REVOKE ALL ON FUNCTION public.add_providers_from_claims(uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_providers_from_claims(uuid, jsonb, text) TO service_role;

-- Only the 'providers' line changes: a deferred Providers step counts as done.
CREATE OR REPLACE FUNCTION public.onboarding_status()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'profile',       coalesce((select group_npi is not null and tax_id_last4 is not null
                                 from organizations where id = public.my_org_id()), false),
    'locations',     exists (select 1 from locations where org_id = public.my_org_id()),
    'providers',     exists (select 1 from providers where org_id = public.my_org_id())
                     or coalesce((select providers_deferred_at is not null
                                    from organizations where id = public.my_org_id()), false),
    'payers',        exists (select 1 from payers    where org_id = public.my_org_id()),
    'baa',           public.has_signed_baa(),
    'upload',        not exists (select 1 from jsonb_array_elements(public.upload_checklist()) i
                                 where (i->>'required')::boolean and not (i->>'done')::boolean),
    'questionnaire', exists (select 1 from questionnaire_responses where org_id = public.my_org_id()),
    'run',           exists (select 1 from audit_runs where org_id = public.my_org_id())
  )
$function$;

REVOKE ALL ON FUNCTION public.onboarding_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.onboarding_status() TO authenticated, service_role;

-- Journal row for 0192 (hash = sha256 of the migration file, created_at = its journal "when").
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
VALUES ('d5717112eb08a36f2bccf1021666edef5175b6e0a8bb3a0d59018aca05578d71', 1796992292601);

COMMIT;

-- Read-only post-check. Expect: 193 | true | 3 | 1 | false | false | true | false | true
SELECT (SELECT count(*) FROM drizzle.__drizzle_migrations) AS journal_rows,
       (SELECT hash = 'd5717112eb08a36f2bccf1021666edef5175b6e0a8bb3a0d59018aca05578d71' FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) AS newest_is_0192,
       (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public'
           AND ((table_name = 'providers' AND column_name IN ('source', 'reviewed_at'))
             OR (table_name = 'organizations' AND column_name = 'providers_deferred_at'))) AS new_columns,
       (SELECT count(*) FROM pg_indexes
         WHERE schemaname = 'public' AND indexname = 'providers_org_npi_active_uniq') AS new_index,
       has_function_privilege('anon', 'public.add_providers_from_claims(uuid,jsonb,text)', 'EXECUTE') AS anon_can_add,
       has_function_privilege('authenticated', 'public.add_providers_from_claims(uuid,jsonb,text)', 'EXECUTE') AS user_can_add,
       has_function_privilege('service_role', 'public.add_providers_from_claims(uuid,jsonb,text)', 'EXECUTE') AS worker_can_add,
       has_function_privilege('anon', 'public.defer_providers_step()', 'EXECUTE') AS anon_can_skip,
       has_function_privilege('authenticated', 'public.defer_providers_step()', 'EXECUTE') AS user_can_skip;
