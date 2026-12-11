-- Standalone: run on an EMPTY scratch database (tests/onboarding-0192.test.ts); stubs only what 0192 touches.
\set ON_ERROR_STOP 1
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT coalesce(current_setting('t.role', true), 'authenticated') $$;
CREATE TABLE organizations(id uuid PRIMARY KEY, name text, group_npi text, tax_id_last4 text);
CREATE TABLE providers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL, full_name text NOT NULL, npi text,
  specialty text, credential text, active boolean DEFAULT true, is_billing boolean NOT NULL DEFAULT true);
CREATE TABLE locations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL, name text, location_npi text);
CREATE TABLE provider_locations(provider_id uuid NOT NULL, location_id uuid NOT NULL, PRIMARY KEY (provider_id, location_id));
CREATE TABLE payers(org_id uuid); CREATE TABLE questionnaire_responses(org_id uuid); CREATE TABLE audit_runs(org_id uuid);
CREATE TABLE engine_settings(key text PRIMARY KEY, value jsonb);
INSERT INTO engine_settings VALUES ('uploads.accept_real', 'false'), ('providers.allow_test_npi', 'true');
CREATE FUNCTION my_org_id() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('t.org', true), '')::uuid $$;
CREATE FUNCTION is_org_owner(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('t.owner', true) = 'on' AND $1 = my_org_id() $$;
CREATE FUNCTION security_session_valid() RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('t.session', true), 'on') = 'on' $$;
CREATE FUNCTION has_signed_baa() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION upload_checklist() RETURNS jsonb LANGUAGE sql AS $$ SELECT '[]'::jsonb $$;
-- Synthetic 1111111111/2222222222 fail the check digit and count as known test NPIs; 1234567890 is simply invalid.
CREATE FUNCTION npi_check_digit_ok(p text) RETURNS boolean LANGUAGE sql AS $$ SELECT p ~ '^[0-9]{10}$' AND p NOT IN ('1111111111', '2222222222', '1234567890') $$;
CREATE FUNCTION is_test_npi(p text) RETURNS boolean LANGUAGE sql AS $$ SELECT p IN ('1111111111', '2222222222') $$;
-- Live provider rule (copied from the database) so the test proves 0192 works with it.
CREATE FUNCTION validate_provider() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE allow_test boolean;
BEGIN
  NEW.npi := nullif(btrim(NEW.npi), '');
  IF TG_OP = 'UPDATE' AND NEW.npi IS NOT DISTINCT FROM OLD.npi AND NEW.is_billing = OLD.is_billing
     AND coalesce(NEW.active, true) = coalesce(OLD.active, true) THEN RETURN NEW; END IF;
  IF NEW.is_billing AND coalesce(NEW.active, true) AND NEW.npi IS NULL THEN
    RAISE EXCEPTION 'An NPI is required for every billing provider' USING ERRCODE = '23514';
  END IF;
  IF NEW.npi IS NOT NULL AND NOT public.npi_check_digit_ok(NEW.npi) THEN
    allow_test := coalesce((SELECT value #>> '{}' FROM engine_settings WHERE key = 'providers.allow_test_npi'), 'false') = 'true';
    IF NOT (allow_test AND public.is_test_npi(NEW.npi)) THEN
      RAISE EXCEPTION 'Enter a valid 10-digit NPI (the check digit does not match)' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.npi IS NOT NULL AND coalesce(NEW.active, true) AND EXISTS (
       SELECT 1 FROM providers p WHERE p.org_id = NEW.org_id AND p.npi = NEW.npi AND coalesce(p.active, true) AND p.id <> NEW.id) THEN
    RAISE EXCEPTION 'This NPI is already added' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER validate_provider BEFORE INSERT OR UPDATE ON providers FOR EACH ROW EXECUTE FUNCTION validate_provider();
-- Live onboarding_status text, so the migration's baseline check passes.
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
    'providers',     exists (select 1 from providers where org_id = public.my_org_id()),
    'payers',        exists (select 1 from payers    where org_id = public.my_org_id()),
    'baa',           public.has_signed_baa(),
    'upload',        not exists (select 1 from jsonb_array_elements(public.upload_checklist()) i
                                 where (i->>'required')::boolean and not (i->>'done')::boolean),
    'questionnaire', exists (select 1 from questionnaire_responses where org_id = public.my_org_id()),
    'run',           exists (select 1 from audit_runs where org_id = public.my_org_id())
  )
$function$;
INSERT INTO organizations VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'Synthetic Practice A TEST', '1999999999', '0012'),
  ('00000000-0000-0000-0000-0000000000b1', 'Synthetic Practice B TEST', '1888888888', '0034');
INSERT INTO locations(id, org_id, name) VALUES ('00000000-0000-0000-0000-00000000a101', '00000000-0000-0000-0000-0000000000a1', 'Main office');
-- Existing rows before the migration: one typed provider, one inactive provider.
INSERT INTO providers(org_id, full_name, npi, specialty, credential) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'Typed By User', '1111111111', 'Dermatology', 'MD');
INSERT INTO providers(org_id, full_name, npi, active, is_billing) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'Left The Practice', '3333333333', false, false);
\i :migration
CREATE FUNCTION expect_error(sql text, needle text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RAISE EXCEPTION 'expected error containing "%" for: %', needle, sql;
EXCEPTION WHEN OTHERS THEN IF position(needle in SQLERRM) = 0 THEN RAISE; END IF; END $$;
DO $$
DECLARE a uuid := '00000000-0000-0000-0000-0000000000a1'; b uuid := '00000000-0000-0000-0000-0000000000b1';
  rows jsonb := '[{"npi":"1111111111","name":"Alice Smith"},{"npi":"2222222222","name":"Bob Lee"},{"npi":"2222222222","name":""},
    {"npi":"1999999999","name":"Group Itself"},{"npi":"3333333333","name":"Back Again"},{"npi":"1234567890","name":"Bad Digit"},
    {"npi":"abc","name":"Not Npi"},"junk"]';
  before_row text; n integer; loc2 uuid;
BEGIN
  ASSERT (SELECT count(*) FROM providers WHERE source = 'manual') = 2, 'existing providers default to manual';
  -- Privileges: worker-only add, browser-only skip, nothing for anonymous.
  ASSERT NOT has_function_privilege('anon', 'add_providers_from_claims(uuid,jsonb,text)', 'EXECUTE'), 'anon add';
  ASSERT NOT has_function_privilege('authenticated', 'add_providers_from_claims(uuid,jsonb,text)', 'EXECUTE'), 'user add';
  ASSERT has_function_privilege('service_role', 'add_providers_from_claims(uuid,jsonb,text)', 'EXECUTE'), 'worker add';
  ASSERT NOT has_function_privilege('anon', 'defer_providers_step()', 'EXECUTE'), 'anon skip';
  ASSERT NOT has_function_privilege('service_role', 'defer_providers_step()', 'EXECUTE'), 'worker skip';
  ASSERT has_function_privilege('authenticated', 'defer_providers_step()', 'EXECUTE'), 'user skip';
  ASSERT NOT has_function_privilege('anon', 'onboarding_status()', 'EXECUTE'), 'anon status';
  ASSERT (SELECT bool_and(proconfig @> ARRAY['search_path=public']) FROM pg_proc
           WHERE proname IN ('add_providers_from_claims', 'defer_providers_step', 'onboarding_status')), 'search_path pinned';
  -- A signed-in user (even with the grant bypassed as table owner) is refused inside the function.
  PERFORM set_config('t.role', 'authenticated', false);
  PERFORM expect_error(format('SELECT add_providers_from_claims(%L, %L::jsonb)', a, rows), 'Not allowed');
  PERFORM set_config('t.role', 'service_role', false);
  -- Only the one provider the practice does not have is added: not the typed one, the inactive one,
  -- the group NPI, the invalid NPI or junk.
  SELECT p::text INTO before_row FROM providers p WHERE npi = '1111111111';
  n := add_providers_from_claims(a, rows);
  ASSERT n = 1, format('one provider added, got %s', n);
  ASSERT (SELECT p::text FROM providers p WHERE npi = '1111111111') = before_row, 'typed provider untouched';
  ASSERT (SELECT count(*) FROM providers WHERE org_id = a) = 3, 'three providers in practice A';
  ASSERT (SELECT full_name = 'Bob Lee' AND active AND NOT is_billing AND source = 'claim_file' AND reviewed_at IS NULL
            FROM providers WHERE org_id = a AND npi = '2222222222'), 'new provider: active, not billing, from claim file, unreviewed';
  ASSERT (SELECT active = false AND full_name = 'Left The Practice' FROM providers WHERE npi = '3333333333'), 'inactive provider not revived';
  ASSERT (SELECT location_id = '00000000-0000-0000-0000-00000000a101' FROM provider_locations pl JOIN providers p ON p.id = pl.provider_id
           WHERE p.npi = '2222222222'), 'linked to the only location';
  -- Idempotent: the same file again adds nothing and changes nothing.
  SELECT string_agg(p::text, '|' ORDER BY id) INTO before_row FROM providers p;
  ASSERT add_providers_from_claims(a, rows) = 0, 'second run adds nothing';
  ASSERT (SELECT string_agg(p::text, '|' ORDER BY id) FROM providers p) = before_row, 'second run changes nothing';
  ASSERT (SELECT count(*) FROM provider_locations) = 1, 'no duplicate link';
  -- A user-edited name survives a later file.
  UPDATE providers SET full_name = 'Dr. Robert Lee', reviewed_at = now() WHERE npi = '2222222222';
  PERFORM add_providers_from_claims(a, rows);
  ASSERT (SELECT full_name FROM providers WHERE npi = '2222222222') = 'Dr. Robert Lee', 'edited name kept';
  -- Several locations: link only by the file's service facility NPI; otherwise leave unlinked.
  INSERT INTO locations(org_id, name, location_npi) VALUES (a, 'Second office', '4444444444') RETURNING id INTO loc2;
  ASSERT add_providers_from_claims(a, '[{"npi":"5555555555","name":"Cara Facility"}]', '4444444444') = 1, 'facility match added';
  ASSERT (SELECT location_id = loc2 FROM provider_locations pl JOIN providers p ON p.id = pl.provider_id WHERE p.npi = '5555555555'), 'linked by facility NPI';
  ASSERT add_providers_from_claims(a, '[{"npi":"6666666666"}]') = 1, 'no-name provider added';
  ASSERT (SELECT full_name = 'Provider (NPI 6666666666)' FROM providers WHERE npi = '6666666666'), 'placeholder name';
  ASSERT NOT EXISTS (SELECT 1 FROM provider_locations pl JOIN providers p ON p.id = pl.provider_id WHERE p.npi = '6666666666'), 'ambiguous location left unlinked';
  -- Tenant isolation and bad input.
  ASSERT (SELECT count(*) FROM providers WHERE org_id = b) = 0, 'practice B untouched';
  ASSERT add_providers_from_claims(a, '{"npi":"7777777777"}') = 0, 'non-array ignored';
  ASSERT add_providers_from_claims('00000000-0000-0000-0000-0000000000c1', rows) = 0, 'unknown practice ignored';
  -- The unique index refuses a second active provider with the same NPI even with the provider rule switched off.
  ALTER TABLE providers DISABLE TRIGGER validate_provider;
  PERFORM expect_error(format('INSERT INTO providers(org_id, full_name, npi) VALUES (%L, ''Duplicate'', ''2222222222'')', a), 'providers_org_npi_active_uniq');
  INSERT INTO providers(org_id, full_name, npi, active, is_billing) VALUES (a, 'Inactive Twin', '2222222222', false, false); -- inactive copies stay allowed
  ALTER TABLE providers ENABLE TRIGGER validate_provider;
  PERFORM expect_error(format('INSERT INTO providers(org_id, full_name, npi, source) VALUES (%L, ''Bad Source'', ''8888888888'', ''other'')', a), 'providers_source_check');
  -- Skipping the Providers step: owner of the own practice only, and it ticks the step.
  PERFORM set_config('t.role', 'authenticated', false);
  PERFORM set_config('t.org', b::text, false);
  ASSERT (onboarding_status()->>'providers')::boolean = false, 'B has no providers yet';
  PERFORM set_config('t.owner', 'off', false);
  PERFORM expect_error('SELECT defer_providers_step()', 'Only the practice owner');
  PERFORM set_config('t.owner', 'on', false);
  PERFORM set_config('t.session', 'off', false);
  PERFORM expect_error('SELECT defer_providers_step()', 'Only the practice owner');
  PERFORM set_config('t.session', 'on', false);
  PERFORM defer_providers_step();
  ASSERT (onboarding_status()->>'providers')::boolean, 'skipped step counts as done';
  ASSERT (SELECT providers_deferred_at IS NULL FROM organizations WHERE id = a), 'other practice not skipped';
  PERFORM set_config('t.org', a::text, false);
  ASSERT (onboarding_status()->>'providers')::boolean, 'practice with providers is done as before';
  ASSERT onboarding_status() ?& ARRAY['profile','locations','providers','payers','baa','upload','questionnaire','run'], 'all keys kept';
END $$;
\echo ONBOARDING 0192 PASSED
