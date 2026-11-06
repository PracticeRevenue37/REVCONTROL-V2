-- Standalone: run on an EMPTY scratch database (tests/recovery-limits.test.ts); stubs only what the functions touch.
\set ON_ERROR_STOP 1
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-0000000000b1'::uuid $$;
CREATE TABLE organizations(id uuid PRIMARY KEY);
CREATE TABLE recovery_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid, claim_line_id uuid, kind text, status text DEFAULT 'identified',
  identified_amount numeric, recovered_amount numeric, recovered_at date, evidence jsonb, updated_at timestamptz);
CREATE TABLE recovery_events(ledger_id uuid, org_id uuid, from_status text, to_status text, amount numeric, source text, changed_by uuid, changed_at timestamptz DEFAULT now(),
  CONSTRAINT recovery_events_source_check CHECK (source IN ('manual','835','sync','appeal')));
CREATE TABLE denials(id uuid DEFAULT gen_random_uuid(), org_id uuid, claim_line_id uuid, appeal_deadline date);
CREATE TABLE audit_log(actor_id uuid, org_id uuid, action text, entity text, entity_id uuid);
CREATE FUNCTION can_manage_actions(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('t.admin', true) = 'on' $$;
CREATE FUNCTION require_admin() RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF NOT is_admin() THEN RAISE EXCEPTION 'NOT_ADMIN'; END IF; END $$;
CREATE FUNCTION security_require_step_up() RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF current_setting('t.stepup', true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'STEP_UP_REQUIRED'; END IF; END $$;
\i :migration
CREATE FUNCTION expect_error(sql text, needle text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RAISE EXCEPTION 'expected error containing "%" for: %', needle, sql;
EXCEPTION WHEN OTHERS THEN IF position(needle in SQLERRM) = 0 THEN RAISE; END IF; END $$;
CREATE FUNCTION line(amt numeric, dl date DEFAULT NULL, k text DEFAULT 'denial') RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE cl uuid := gen_random_uuid(); id uuid; BEGIN
  INSERT INTO recovery_ledger(org_id, claim_line_id, kind, identified_amount) VALUES ('00000000-0000-0000-0000-0000000000a1', cl, k, amt) RETURNING recovery_ledger.id INTO id;
  IF dl IS NOT NULL THEN INSERT INTO denials(org_id, claim_line_id, appeal_deadline) VALUES ('00000000-0000-0000-0000-0000000000a1', cl, dl); END IF;
  RETURN id; END $$;
CREATE FUNCTION work(id uuid) RETURNS void LANGUAGE sql AS $$ SELECT recovery_set_status(id, 'in_progress', null, null) $$;
INSERT INTO organizations VALUES ('00000000-0000-0000-0000-0000000000a1');
DO $$ DECLARE a uuid; v jsonb; BEGIN
  -- Default minimum $25: $24.99 refused, $25 worked.
  PERFORM expect_error(format('SELECT work(%L)', line(24.99)), 'Below minimum ($25.00)');
  PERFORM work(line(25));
  -- Past deadline refused on work; unknown deadline (underpayment) allowed.
  PERFORM expect_error(format('SELECT work(%L)', line(100, current_date - 1)), 'Past payer appeal deadline');
  PERFORM work(line(100, null, 'underpayment'));
  -- Daily sweep: identified past-deadline denial -> not pursued with reason; future/unknown untouched.
  a := line(80, current_date - 3); PERFORM line(80, current_date + 10); PERFORM line(80);
  ASSERT recovery_skip_past_deadline() = 2, 'two past-deadline lines skipped (incl. the one refused above)';
  ASSERT (SELECT status || '|' || skip_reason FROM recovery_ledger WHERE id = a) = 'not_pursued|Past payer appeal deadline (' || to_char(current_date - 3, 'DD Mon YYYY') || ')', 'skip reason';
  ASSERT (SELECT count(*) FROM recovery_ledger WHERE status = 'identified' AND identified_amount = 80) = 2, 'future and unknown not skipped';
  -- Settings: admin + authenticator code + reason, logged.
  PERFORM expect_error('SELECT admin_set_recovery_limits(''00000000-0000-0000-0000-0000000000a1'', 10, 3, 15, ''pilot'')', 'STEP_UP_REQUIRED');
  PERFORM set_config('t.stepup', 'on', false);
  PERFORM expect_error('SELECT admin_set_recovery_limits(''00000000-0000-0000-0000-0000000000a1'', 10, 3, 15, ''pilot'')', 'NOT_ADMIN');
  PERFORM set_config('t.admin', 'on', false);
  PERFORM expect_error('SELECT admin_set_recovery_limits(''00000000-0000-0000-0000-0000000000a1'', 10, 3, 15, '' '')', 'reason');
  PERFORM expect_error('SELECT admin_set_recovery_limits(''00000000-0000-0000-0000-0000000000a1'', 10, 3, 101, ''x'')', 'between 0 and 100');
  PERFORM admin_set_recovery_limits('00000000-0000-0000-0000-0000000000a1', 10, 3, 15, 'pilot');
  ASSERT EXISTS (SELECT 1 FROM audit_log WHERE action = 'recovery_limits_set'), 'logged';
  -- Cap 3 per month: 2 already worked this month, 1 more allowed, the next refused.
  PERFORM work(line(12));
  PERFORM expect_error(format('SELECT work(%L)', line(12)), 'Monthly recovery limit reached (3 lines)');
  -- Next month resets the count.
  UPDATE recovery_events SET changed_at = date_trunc('month', now()) - interval '1 day';
  PERFORM work(line(12));
  -- Fee is display data only: nothing besides the setting is written.
  v := recovery_limits_view('00000000-0000-0000-0000-0000000000a1');
  ASSERT (v->>'fee_pct')::numeric = 15 AND (v->>'worked_this_month')::int = 1 AND (v->>'min_line_usd')::numeric = 10, 'view';
END $$;
SELECT 'RECOVERY LIMITS PASSED';
