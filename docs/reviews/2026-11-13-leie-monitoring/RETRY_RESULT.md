# Ordered retry — 13 November 2026, 14:17 UTC instruction

Previously confirmed private export: rcm-audit_261113.backup, completed 12:42:31.811004 UTC, 19,248,526 bytes. Uploads OFF before and after.

## 1. Monthly monitoring — strict effective-access FAIL; undo completed

- Applied 0160_monitoring_dispatch_restore_private.sql, retaining the existing table and restoring the reviewed dispatcher, with explicit sandbox_exec revocation.
- Added the exact reviewed November completion record separately through the data tool: 2026-11-01, completed 2026-11-03 06:00:05.140837 UTC, one run. No dispatch function invoked by these checks.
- Direct table ACL PASS: only postgres and service_role; RLS PASS; November record PASS. sandbox_exec access removed.
- Effective-access FAIL: pg_read_all_data, pg_write_all_data, supabase_etl_admin and supabase_read_only_user retain table access through platform-wide privileges; supabase_admin is superuser. Thus direct ACL correction cannot establish literal owner/service_role-only access. No platform-wide role permissions changed.
- Reviewed undo applied as 0161_monitoring_dispatch_restore_undo.sql; exact newly restored November record removed.
- Post-undo PASS: dispatcher EXECUTE denied to service_role, anon, authenticated and sandbox_exec; November record count zero. Owner can execute as expected. Table history retained, RLS and sandbox_exec revocation retained.

## 2. Schedule — stopped, unchanged

Managed job 6 monitoring-monthly remains active, 0 6 3 * *, same target and static body. No deletion attempted.

## 3. Idle timeout — stopped, unchanged

Live security_session_valid recaptured before application; definition fingerprint acc9c906f84260e7a6c2483d283be22f and original owner/authenticated/service_role ACL. Post-stop fingerprint identical. No security_session_activity table or security_note_activity function applied. Existing policies untouched.

## Verification and limits

- Exact byte-identical 0160/0161 migration mirrors saved in supabase-source/migrations.
- Existing disposable role-isolation assertions now include sandbox_exec denial on worker-history tables; not executed against production.
- Full offline suite: 171 files passed, 1,175 tests passed, 14 skipped, zero failed after saving required mirrors. Initial two mirror-coverage failures were resolved by those copies.
- Preview build log OK. No publish, token rotation, audit/AI execution, report or review-queue changes.
- Hosted isolated-role/session behavior not tested; no production synthetic fixtures created. Platform global privileges need an explicit policy decision before this strict access requirement can pass. Table-level REVOKE alone cannot remove inherited global privileges or superuser powers.