# Internal organization and first staff profile: findings and SQL for review

Nothing was run except read-only SELECTs and file reads. The SQL below is for you to review and run yourself.

## 1. How the internal organization was originally created

Source: `drizzle/migrations/0006_0010_onboarding_and_upload.sql`, lines 1 to 3:

```sql
insert into organizations (id, name, is_internal, lead_status)
values ('00000000-0000-0000-0000-000000000001', 'Internal team', true, null)
on conflict (id) do nothing;
```

- Only four columns are set. Every other column takes its default (`plan = 'free'`, `is_test = false`, `is_client = false`, `timezone = 'America/New_York'`). `lead_status` is explicitly NULL, not the default `'signed_up'`.
- The same migration defines `public.bootstrap_admin(p_email)`, which inserts a profile with `org_id` = internal org and `role = 'admin'`. That is how the first admin was made. It still exists in the connected database, but it stores the email as `full_name`, so the SQL below inserts directly instead.
- A second fixed organization comes from `0011_0013a_admin_security.sql`: id `...0002`, name `Removed users (no access)`, `is_internal = true`, `lead_status = null`. `remove_team_member` moves removed practice users into it, so removing a team member fails without it. Staff accounts do not need it.

Related rows a staff account depends on: none beyond the organization row.

- No org settings, seat or BAA rows are needed. `profiles_seat_guard` only limits `practice_owner` / `practice_member`, and skips internal organizations anyway.
- The other profile insert triggers (welcome email, conversion, CRM refresh) act only on `practice_owner`. The organization CRM trigger is skipped when `is_internal` is true. So the script queues no email and no CRM event.
- `staff_mfa_state` needs no row; the hourly `staff-mfa-check` job maintains it.
- `profiles.id` has a foreign key to `auth.users`. Your user `8540d930-…fc52` exists there and its email is confirmed.
- Two-step sign-in is always required for staff (`staff_mfa_required()` returns true). Your account has 0 verified authenticators, so `is_admin()` stays false until you enrol one at first sign-in.

## 2. Other migration-inserted rows: connected database vs migrations

Present and matching the bootstrap's expected counts:

| Item | Rows |
|---|---|
| engine_settings / feature_flags / fix_templates / help_articles | 40 / 15 / 30 / 6 |
| plan_features / plan_settings / prompt_versions (2 active) / prompt_regressions | 9 / 3 / 6 / 1 |
| questionnaire_questions / specialty_rules / ref_datasets / ref_em_benchmarks | 16 / 21 / 12 / 72 |
| All 13 copied reference tables (`bootstrap/ref_counts.sql`) | all equal expected |
| app_private.cron_config, storage buckets, audit_jobs queue, realtime tables, cron jobs | 1, 3, 1, 2, 7 |

Missing:

| Item | Source | Effect while missing |
|---|---|---|
| `organizations` row `...0001` Internal team | 0006 | Staff profiles cannot be created (foreign key); admin alert emails are queued against this org |
| `organizations` row `...0002` Removed users | 0011 | Removing a practice team member fails |
| `ops_alert_state` row `admin-alert:v2:installed` | 0168 | `admin_alert_v2_ready()` is false and `publish_admin_alert_v2` returns NULL, so admin alert emails never publish |
| Schema `private` and table `private.match_hash_key` (one random key row) | 0125 | `public.match_hash()` exists but its table does not, so anything that fingerprints a free audit (per `src/backend/AGENTS.md`, `start_audit`) will error. This is a missing schema object, not only a row; the bootstrap covered `public` and `app_private` only |

Empty by design, no action: `ref_leie`, `ref_sam` (filled by loaders once scheduled jobs are on), `audit_log`, `tier2_cancel_reasons`, `ledger_archive_20261110`, `release_notes`, `status_incidents`, `staff_mfa_state` (operational or customer data).

Not compared row by row: values inside the config tables. Counts match the bootstrap README; five spot-checked setting keys are present and `uploads.accept_real` is `false`.

## 3. SQL to review (not run)

### Script A: what you asked for

```sql
BEGIN;

-- a) Internal organization, exactly as migration 0006 created it.
INSERT INTO public.organizations (id, name, is_internal, lead_status)
VALUES ('00000000-0000-0000-0000-000000000001', 'Internal team', true, NULL)
ON CONFLICT (id) DO NOTHING;

-- Holding organization for removed practice users, exactly as migration 0011 created it.
-- Not needed for staff; delete this statement if you want only the internal organization.
INSERT INTO public.organizations (id, name, is_internal, lead_status)
VALUES ('00000000-0000-0000-0000-000000000002', 'Removed users (no access)', true, NULL)
ON CONFLICT (id) DO NOTHING;

-- b) Staff profile. Stops with a clear message if the sign-in account is missing.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users
                 WHERE id = '8540d930-521a-4dc8-8138-811cadd6fc52') THEN
    RAISE EXCEPTION 'STOP: auth user 8540d930-521a-4dc8-8138-811cadd6fc52 not found';
  END IF;
END $$;

INSERT INTO public.profiles (id, org_id, full_name, role)
VALUES ('8540d930-521a-4dc8-8138-811cadd6fc52',
        '00000000-0000-0000-0000-000000000001',
        'Fiza Rashid',
        'admin'::public.app_role)
ON CONFLICT (id) DO NOTHING;

-- Check before committing: expect 2 organizations and 1 admin profile.
SELECT id, name, is_internal, lead_status, plan, is_test
FROM public.organizations
WHERE id IN ('00000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-000000000002');

SELECT id, org_id, full_name, role, deactivated_at
FROM public.profiles
WHERE id = '8540d930-521a-4dc8-8138-811cadd6fc52';

COMMIT;
```

Re-run behaviour: every insert is `ON CONFLICT (id) DO NOTHING`, so a second run changes nothing. It deliberately does not update an existing profile, because updates to `profiles` pass through the `security_role_step_up` trigger.

### Script B: optional, the two other gaps from section 2

Separate because you did not ask for it and the first part creates a schema. Statements are copied from migrations 0125 and 0168.

```sql
BEGIN;

-- From 0125: private key used by public.match_hash(). A new random key is correct here:
-- this database has no stored fingerprints to stay compatible with.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM public, anon, authenticated;
CREATE TABLE IF NOT EXISTS private.match_hash_key (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  k  text NOT NULL
);
INSERT INTO private.match_hash_key (k)
VALUES (encode(extensions.gen_random_bytes(32), 'hex'))
ON CONFLICT DO NOTHING;
REVOKE ALL ON private.match_hash_key FROM public, anon, authenticated;

-- From 0168: marker that switches admin alerts on from this moment.
INSERT INTO public.ops_alert_state (kind, last_sent_at)
VALUES ('admin-alert:v2:installed', clock_timestamp())
ON CONFLICT (kind) DO NOTHING;

COMMIT;
```

## Technical notes

- Run as the database owner in the SQL editor; both scripts rely on bypassing row-level security.
- Script A writes no `audit_log` entry. The app's own "invite staff" path writes one (`invite_staff:admin`); I left it out to avoid touching the hash-chained log by hand.
- I did not execute either script, even in a rolled-back transaction, so they are untested against the live database. Column names, defaults, constraints and triggers they rely on were read from the connected database.
- No repo files change. If you want the `private` schema gap closed for future fresh databases too, that belongs in `bootstrap/` as a follow-up.
