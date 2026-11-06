-- Standalone: run on an EMPTY scratch database (tests/email-grouping.test.ts); stubs only the tables the function touches.
\set ON_ERROR_STOP 1
CREATE TABLE organizations(id uuid PRIMARY KEY, name text);
CREATE TABLE files(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid, parent_file_id uuid, status text, created_at timestamptz DEFAULT now());
CREATE TABLE email_outbox(id bigserial PRIMARY KEY, org_id uuid, to_email text, template text, data jsonb, dedupe_key text UNIQUE,
  status text DEFAULT 'pending', attempts int DEFAULT 0, error text, created_at timestamptz DEFAULT now(), sent_at timestamptz);
CREATE FUNCTION owner_email(uuid) RETURNS text LANGUAGE sql AS $$ SELECT 'owner@example.test' $$;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
\i :migration
CREATE TRIGGER files_email AFTER UPDATE OF status ON files FOR EACH ROW EXECUTE FUNCTION email_on_file();
INSERT INTO organizations VALUES ('00000000-0000-0000-0000-0000000000a1', 'Synthetic TEST practice');
-- 1) One ZIP: 47 files, 44 rejected -> exactly one email "44 of 47".
INSERT INTO files(org_id, status) SELECT '00000000-0000-0000-0000-0000000000a1', 'processing' FROM generate_series(1,47);
UPDATE files SET status = 'failed' WHERE id IN (SELECT id FROM files ORDER BY id LIMIT 44);
UPDATE files SET status = 'parsed' WHERE status = 'processing';
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM email_outbox) = 1, 'batch must produce one email';
  ASSERT (SELECT data->>'count' FROM email_outbox) = '44', 'count 44';
  ASSERT (SELECT data->>'total' FROM email_outbox) = '47', 'total 47';
  ASSERT (SELECT send_after > now() FROM email_outbox), 'waits for the batch to finish';
END $$;
-- 2) Sent, then more problems within 30 min -> ONE follow-up held until 30 min after the send.
UPDATE email_outbox SET status = 'sent', sent_at = now() - interval '5 minutes';
INSERT INTO files(org_id, status) SELECT '00000000-0000-0000-0000-0000000000a1', 'processing' FROM generate_series(1,3);
UPDATE files SET status = 'needs_mapping' WHERE status = 'processing';
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM email_outbox) = 2, 'one follow-up only';
  ASSERT (SELECT data->>'count' FROM email_outbox WHERE status = 'pending') = '3', 'follow-up groups 3';
  ASSERT (SELECT (data->>'follow_up')::boolean AND send_after BETWEEN now() + interval '24 minutes' AND now() + interval '26 minutes'
          FROM email_outbox WHERE status = 'pending'), 'follow-up waits until 30 min after last send';
END $$;
-- 3) Daily cap: at most 5 per practice per 24h.
DO $$ BEGIN FOR i IN 1..10 LOOP
  UPDATE email_outbox SET status = 'sent', sent_at = now() - interval '2 hours' WHERE status = 'pending';
  INSERT INTO files(org_id, status) VALUES ('00000000-0000-0000-0000-0000000000a1', 'processing');
  UPDATE files SET status = 'failed' WHERE status = 'processing';
END LOOP;
  ASSERT (SELECT count(*) FROM email_outbox) = 5, format('cap 5, got %s', (SELECT count(*) FROM email_outbox));
END $$;
SELECT 'UPLOAD PROBLEM GROUPING PASSED';
