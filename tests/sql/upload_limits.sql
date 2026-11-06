-- Standalone: run on an EMPTY scratch database (tests/upload-limits.test.ts); stubs only what the functions touch.
\set ON_ERROR_STOP 1
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-0000000000b1'::text::uuid $$;
CREATE SCHEMA storage; CREATE TABLE storage.objects(bucket_id text, name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1) - 1] $$;
CREATE TABLE organizations(id uuid PRIMARY KEY, name text, lead_status text);
CREATE TABLE files(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid, uploaded_by uuid, storage_path text, original_name text,
  detected_type text, status text, size_bytes bigint, parent_file_id uuid, error jsonb, created_at timestamptz DEFAULT now(),
  processing_started_at timestamptz, validation_status text);
CREATE TABLE audit_log(actor_id uuid, org_id uuid, action text, entity text, entity_id uuid);
CREATE FUNCTION my_org_id() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-0000000000a1'::uuid $$;
CREATE FUNCTION is_practice_user(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION is_member(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('t.admin', true) = 'on' $$;
CREATE FUNCTION has_signed_baa() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION uploads_open() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION security_require_step_up() RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF current_setting('t.stepup', true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'STEP_UP_REQUIRED'; END IF; END $$;
CREATE FUNCTION require_admin() RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF NOT is_admin() THEN RAISE EXCEPTION 'NOT_ADMIN'; END IF; END $$;
\i :migration
INSERT INTO organizations VALUES ('00000000-0000-0000-0000-0000000000a1', 'Synthetic Upload Lab TEST', 'baa_signed');
CREATE FUNCTION expect_error(sql text, needle text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RAISE EXCEPTION 'expected error containing "%" for: %', needle, sql;
EXCEPTION WHEN OTHERS THEN IF position(needle in SQLERRM) = 0 THEN RAISE; END IF; END $$;
CREATE FUNCTION reg(b uuid, n int, sz bigint DEFAULT 1000) RETURNS void LANGUAGE plpgsql AS $$
BEGIN FOR i IN 1..n LOOP PERFORM register_file('00000000-0000-0000-0000-0000000000a1/' || b || '/f' || i || '.csv', 'f.csv', 'auto', sz); END LOOP; END $$;
DO $$ DECLARE b uuid; BEGIN
  -- Per upload: 100 files OK, 101 refused; 500 MB OK, 501 MB refused.
  PERFORM expect_error('SELECT start_upload_batch(101, 1)', 'up to 100 files');
  PERFORM expect_error('SELECT start_upload_batch(1, 501::bigint * 1048576)', 'up to 500 MB');
  b := start_upload_batch(100, 500::bigint * 1048576);
  -- Each file still max 50 MB.
  PERFORM expect_error(format('SELECT register_file(%L, %L, %L, %s)', '00000000-0000-0000-0000-0000000000a1/' || b || '/big.csv', 'big.csv', 'auto', 50 * 1048576 + 1), 'over 50 MB');
  PERFORM reg(b, 100);
  -- A 101st file in the same batch is refused, and the storage gate closes.
  PERFORM expect_error(format('SELECT reg(%L, 1)', b), 'larger than planned');
  ASSERT NOT upload_batch_open('00000000-0000-0000-0000-0000000000a1', b::text), 'full batch closes storage';
  ASSERT NOT upload_batch_open('00000000-0000-0000-0000-0000000000a1', 'not-a-batch'), 'unknown folder refused';
  -- Unregistered path (no batch) is refused at registration.
  PERFORM expect_error('SELECT register_file(''00000000-0000-0000-0000-0000000000a1/x.csv'', ''x.csv'', ''auto'', 10)', 'expired');
  -- Per day: 300 files. 200 more fit, the 301st is refused with the exact message.
  b := start_upload_batch(100, 1000000); PERFORM reg(b, 100);
  b := start_upload_batch(100, 1000000); PERFORM reg(b, 100);
  ASSERT (SELECT used_today FROM upload_limits('00000000-0000-0000-0000-0000000000a1')) = 300, 'used 300';
  PERFORM expect_error('SELECT start_upload_batch(1, 10)', 'Daily upload limit reached — try again tomorrow or contact support');
  -- ZIP members count toward the day too.
  ASSERT NOT upload_zip_members_allowed((SELECT id FROM files LIMIT 1), 1), 'zip refused at daily limit';
  -- Admin raise needs an authenticator proof and a reason, and is logged.
  PERFORM set_config('t.admin', 'on', false);
  PERFORM expect_error('SELECT admin_set_upload_limits(''00000000-0000-0000-0000-0000000000a1'', null, null, 400, ''pilot'')', 'STEP_UP_REQUIRED');
  PERFORM set_config('t.stepup', 'on', false);
  PERFORM expect_error('SELECT admin_set_upload_limits(''00000000-0000-0000-0000-0000000000a1'', null, null, 400, '''')', 'reason');
  PERFORM admin_set_upload_limits('00000000-0000-0000-0000-0000000000a1', null, null, 400, 'pilot onboarding');
  ASSERT EXISTS (SELECT 1 FROM audit_log WHERE action = 'admin_set_upload_limits:default/default/400'), 'logged';
  PERFORM set_config('t.admin', 'off', false);
  b := start_upload_batch(1, 1000); PERFORM reg(b, 1);
  -- Queue: oldest first, and only one file of the practice at a time.
  ASSERT claim_next_upload_file('00000000-0000-0000-0000-0000000000a1') = (SELECT id FROM files ORDER BY created_at, id LIMIT 1), 'oldest first';
  ASSERT claim_next_upload_file('00000000-0000-0000-0000-0000000000a1') IS NULL, 'one at a time';
END $$;
SELECT 'UPLOAD LIMITS PASSED';
