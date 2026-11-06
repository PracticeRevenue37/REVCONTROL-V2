-- Standalone: run on an EMPTY scratch database (tests/repeat-free-audit.test.ts); stubs only what the functions touch.
\set ON_ERROR_STOP 1
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto SCHEMA extensions;
CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-0000000000b1'::uuid $$;
CREATE TYPE run_status AS ENUM ('draft','queued','running','scoring','complete','failed','cancelled');
CREATE TABLE organizations(id uuid PRIMARY KEY, name text, group_npi text, tax_id_last4 text, plan text DEFAULT 'free',
  is_test boolean DEFAULT false, is_internal boolean DEFAULT false, contact_consent_ip text, created_at timestamptz DEFAULT now());
CREATE TABLE profiles(id uuid, org_id uuid, phone text, role text);
CREATE TABLE providers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid, npi text);
CREATE TABLE claims(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid, provider_id uuid, claim_number text, dos date);
CREATE TABLE claim_lines(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid, org_id uuid, cpt text, charge numeric);
CREATE TABLE payers(id uuid PRIMARY KEY, payer_type text);
ALTER TABLE claims ADD COLUMN payer_id uuid;
CREATE TABLE audit_runs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid, tier int, status run_status, period_start date, period_end date,
  totals jsonb, cancelled_at timestamptz, cancelled_by uuid, cancel_reason text);
CREATE TABLE engine_jobs(run_id uuid, org_id uuid, engine text);
CREATE TABLE audit_log(actor_id uuid, org_id uuid, action text, entity text, entity_id uuid);
CREATE TABLE emails(org_id uuid, template text, dedupe text);
CREATE TABLE enqueued(run_id uuid);
CREATE FUNCTION my_org_id() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('t.org')::uuid $$;
CREATE FUNCTION is_org_owner(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION has_signed_baa() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION upload_checklist() RETURNS jsonb LANGUAGE sql AS $$ SELECT '[]'::jsonb $$;
CREATE FUNCTION feature_enabled(text, uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION owner_email(uuid) RETURNS text LANGUAGE sql AS $$ SELECT 'owner@' || CASE WHEN $1::text LIKE '%c1' THEN 'gmail.com' ELSE 'clinic' || right($1::text, 1) || '.example' END $$;
CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('t.admin', true) = 'on' $$;
CREATE FUNCTION require_admin() RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF NOT is_admin() THEN RAISE EXCEPTION 'NOT_ADMIN'; END IF; END $$;
CREATE FUNCTION security_require_step_up() RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF current_setting('t.stepup', true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'STEP_UP_REQUIRED'; END IF; END $$;
CREATE FUNCTION enqueue_audit_run(p uuid) RETURNS int LANGUAGE sql AS $$ INSERT INTO enqueued VALUES (p); SELECT 1 $$;
CREATE FUNCTION audit_wake_worker() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION queue_email(o uuid, t text, d jsonb, k text) RETURNS void LANGUAGE sql AS $$ INSERT INTO emails VALUES (o, t, k) $$;
\i :migration

INSERT INTO payers VALUES ('00000000-0000-0000-0000-00000000aaaa', 'commercial');
-- Seed one practice with providers and claim lines. p_claims lines; p_npis providers.
CREATE FUNCTION seed(o uuid, p_npis text[], p_claims int, p_prefix text DEFAULT 'CLM') RETURNS void LANGUAGE plpgsql AS $$
DECLARE pid uuid; c uuid; i int; n text; BEGIN
  FOREACH n IN ARRAY p_npis LOOP
    INSERT INTO providers(org_id, npi) VALUES (o, n) RETURNING id INTO pid;
    INSERT INTO claims(org_id, provider_id, claim_number, dos, payer_id) VALUES (o, pid, 'X' || n, date '2026-01-01', '00000000-0000-0000-0000-00000000aaaa') RETURNING id INTO c;
    INSERT INTO claim_lines(claim_id, org_id, cpt, charge) VALUES (c, o, '99213', 125);
  END LOOP;
  FOR i IN 1..p_claims LOOP
    INSERT INTO claims(org_id, claim_number, dos, payer_id) VALUES (o, p_prefix || i, date '2026-02-01' + i, '00000000-0000-0000-0000-00000000aaaa') RETURNING id INTO c;
    INSERT INTO claim_lines(claim_id, org_id, cpt, charge) VALUES (c, o, '99213', 125);
  END LOOP;
END $$;
CREATE FUNCTION start_as(o uuid) RETURNS run_status LANGUAGE plpgsql AS $$
DECLARE r uuid; BEGIN PERFORM set_config('t.org', o::text, false); r := start_audit(); RETURN (SELECT status FROM audit_runs WHERE id = r); END $$;
CREATE FUNCTION expect_error(sql text, needle text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RAISE EXCEPTION 'expected error containing "%" for: %', needle, sql;
EXCEPTION WHEN OTHERS THEN IF position(needle in SQLERRM) = 0 THEN RAISE; END IF; END $$;

-- Base: first free audit (a1) — always runs.
INSERT INTO organizations(id, name, group_npi, tax_id_last4, contact_consent_ip) VALUES
 ('00000000-0000-0000-0000-0000000000a1', 'Lakeside Dermatology, PLLC', '1111111111', '1234', '203.0.113.7');
DO $$ BEGIN
  PERFORM seed('00000000-0000-0000-0000-0000000000a1', array['2000000001','2000000002','2000000003'], 20);
  ASSERT start_as('00000000-0000-0000-0000-0000000000a1') = 'queued', 'first free audit runs';
  ASSERT (SELECT count(*) FROM free_audit_fingerprints WHERE org_id = '00000000-0000-0000-0000-0000000000a1') = 1 + 1 + 3 + 23, 'fingerprints stored';
  ASSERT NOT EXISTS (SELECT 1 FROM free_audit_fingerprints WHERE value_hash !~ '^[0-9a-f]{64}$'), 'only hashes stored';
END $$;

INSERT INTO organizations(id, name, group_npi, tax_id_last4, contact_consent_ip, plan, is_test) VALUES
 ('00000000-0000-0000-0000-0000000000b2', 'Other A', '1111111111', null, null, 'free', false),          -- same group NPI
 ('00000000-0000-0000-0000-0000000000b3', 'Different Name Clinic', null, '1234', null, 'free', false), -- tax last4 only
 ('00000000-0000-0000-0000-0000000000b4', 'lakeside dermatology', null, '1234', null, 'free', false),  -- tax + similar name
 ('00000000-0000-0000-0000-0000000000b5', 'NPI Clinic', null, null, null, 'free', false),              -- 2 of 3 NPIs
 ('00000000-0000-0000-0000-0000000000b6', 'Claims Clinic', null, null, null, 'free', false),           -- 10 matching claim lines
 ('00000000-0000-0000-0000-0000000000b7', 'Signals Only', null, null, '203.0.113.7', 'free', false),   -- same IP + domain, nothing else
 ('00000000-0000-0000-0000-0000000000b8', 'Paid Copy', '1111111111', null, null, 'monitoring', false), -- paid: never checked
 ('00000000-0000-0000-0000-0000000000b9', 'Test Copy', '1111111111', null, null, 'free', true),        -- TEST: never checked
 ('00000000-0000-0000-0000-0000000000c1', 'One NPI', null, null, null, 'free', false),                 -- 1 shared NPI: below minimum 2
 ('00000000-0000-0000-0000-0000000000c2', 'Nine Lines', null, null, null, 'free', false);              -- 9 matching lines: below 10
DO $$ BEGIN
  PERFORM seed('00000000-0000-0000-0000-0000000000b2', array['3000000001'], 0);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b2') = 'draft', 'same group NPI held';
  PERFORM seed('00000000-0000-0000-0000-0000000000b3', array['3000000002'], 0);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b3') = 'queued', 'tax last4 alone does not hold';
  PERFORM seed('00000000-0000-0000-0000-0000000000b4', array['3000000003'], 0);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b4') = 'draft', 'tax last4 + similar name held';
  PERFORM seed('00000000-0000-0000-0000-0000000000b5', array['2000000001','2000000002','3000000004'], 0);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b5') = 'draft', '2 of 3 NPIs held';
  PERFORM seed('00000000-0000-0000-0000-0000000000b6', array['3000000005'], 10);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b6') = 'draft', '10 matching claim lines held';
  PERFORM seed('00000000-0000-0000-0000-0000000000b7', array['3000000006'], 0);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b7') = 'queued', 'signals alone never hold';
  PERFORM seed('00000000-0000-0000-0000-0000000000b8', array['2000000001','2000000002'], 20);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b8') = 'queued', 'paid practice never held';
  PERFORM seed('00000000-0000-0000-0000-0000000000b9', array['2000000001','2000000002'], 20);
  ASSERT start_as('00000000-0000-0000-0000-0000000000b9') = 'queued', 'TEST practice never held';
  PERFORM seed('00000000-0000-0000-0000-0000000000c1', array['2000000003','3000000007','3000000008'], 0);
  ASSERT start_as('00000000-0000-0000-0000-0000000000c1') = 'queued', '1 shared NPI below minimum';
  PERFORM seed('00000000-0000-0000-0000-0000000000c2', array['3000000009'], 9);
  ASSERT start_as('00000000-0000-0000-0000-0000000000c2') = 'queued', '9 claim lines below threshold';
  ASSERT (SELECT rules->'provider_npi'->>'matched' FROM free_audit_reviews WHERE org_id = '00000000-0000-0000-0000-0000000000b5') = '2', 'NPI strength recorded';
  ASSERT (SELECT (rules->'claim_hash'->>'matched')::int FROM free_audit_reviews WHERE org_id = '00000000-0000-0000-0000-0000000000b6') = 10, 'claim strength recorded';
  -- A held practice cannot start another free audit while its review is pending.
  PERFORM set_config('t.org', '00000000-0000-0000-0000-0000000000b2', false);
  PERFORM expect_error('SELECT start_audit()', 'being reviewed');
END $$;

-- Admin decisions: admin + fresh authenticator code + reason; both logged.
DO $$ DECLARE rv uuid; rj uuid; BEGIN
  SELECT id INTO rv FROM free_audit_reviews WHERE org_id = '00000000-0000-0000-0000-0000000000b2';
  SELECT id INTO rj FROM free_audit_reviews WHERE org_id = '00000000-0000-0000-0000-0000000000b4';
  PERFORM expect_error(format('SELECT admin_decide_repeat_audit(%L, true, ''ok'')', rv), 'STEP_UP_REQUIRED');
  PERFORM set_config('t.stepup', 'on', false);
  PERFORM expect_error(format('SELECT admin_decide_repeat_audit(%L, true, ''ok'')', rv), 'NOT_ADMIN');
  PERFORM set_config('t.admin', 'on', false);
  PERFORM expect_error(format('SELECT admin_decide_repeat_audit(%L, true, '' '')', rv), 'reason');
  PERFORM admin_decide_repeat_audit(rv, true, 'Same owner, new location — allowed');
  ASSERT (SELECT r.status FROM audit_runs r JOIN free_audit_reviews v ON v.run_id = r.id WHERE v.id = rv) = 'queued', 'approve releases to queue';
  ASSERT EXISTS (SELECT 1 FROM enqueued e JOIN free_audit_reviews v ON v.run_id = e.run_id WHERE v.id = rv), 'approve enqueues';
  PERFORM admin_decide_repeat_audit(rj, false, 'Duplicate of Lakeside');
  ASSERT (SELECT r.status FROM audit_runs r JOIN free_audit_reviews v ON v.run_id = r.id WHERE v.id = rj) = 'cancelled', 'reject cancels';
  ASSERT EXISTS (SELECT 1 FROM emails WHERE template = 'repeat_audit_declined' AND org_id = '00000000-0000-0000-0000-0000000000b4'), 'reject emails practice';
  PERFORM expect_error(format('SELECT admin_decide_repeat_audit(%L, true, ''again'')', rj), 'already decided');
  ASSERT (SELECT count(*) FROM audit_log WHERE action IN ('repeat_free_audit_approved','repeat_free_audit_rejected')) = 2, 'both logged';
  ASSERT jsonb_array_length(admin_repeat_audit_reviews()) = 4, 'admin list';
END $$;
SELECT 'REPEAT FREE AUDIT PASSED';
