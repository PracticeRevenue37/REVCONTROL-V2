# Ordered application result

Backup evidence: Fiza reported automatic snapshot November 12, 2026 15:30 UTC on the Backups page. No independent backup inventory tool available.

## Item 1: 0155_appeal_letter_letter_first_placeholders.sql
Applied once. Live before/after function definitions differed only in `[A-Z_]+` becoming `[A-Z][A-Z0-9_]*`. Owner postgres; ACL unchanged `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`. Signature, definer status, search path, access/length checks and audit write unchanged. SQL expression checks accept ICD10 and reject digit-first placeholders/literal digits. Safe exact P0001 refusal rendering already exists; unknown errors retain generic fallback. No new UI code was necessary.

## Item 2: 0156_security_session_policy_initplan.sql
Applied once, after item 1 checks passed. The migration captures and checks the reviewed live policy fingerprint before executing exactly 69 ALTER POLICY statements generated from those live expressions. It changes only session-call wrappers and aborts transactionally on any mismatch. No policy recreation, roles/modes/commands/grants or RLS settings changed.

Independent post-application checks:
- Policies: 69.
- Before fingerprint and after fingerprint with only the PostgreSQL-rendered SELECT wrapper removed: `e9abe7e0f2940f181340852ef9253699`, identical.
- Grants + RLS/forced-RLS flags for public/storage tables before/after: `cfc103d645f899e43ec715d4a99253d5`, identical.
- Existing session verifier function untouched.
- uploads.accept_real remains false.

No check failed; no undo executed. Saved rollback packages remain at `docs/reviews/2026-11-12-appeals-placeholder/undo.sql` and `docs/reviews/2026-11-12-security-plans/speed.undo.sql`. Applying undo later requires explicit approval and a new recorded migration; do not edit applied history.

## Repository and validation
Both exact applied migrations copied into supabase-source/migrations under identical names and bytes; supabase/migrations untouched.
Full Vitest 1010 passed/14 skipped; remaining Bun 6 passed/5 skipped. Combined 1016 passed/19 skipped/0 failed. Preview build OK.

No publication, real letter save, review-queue action, report release, audit rerun, LEIE reload, flag change, email or upload enabling. No secrets required. Schema changes are live immediately despite no publication.

## Limits
Genuine authorized letter-save flow, per-role negative controls and latency improvement are not verified. The wrapper comparison proves expression-only changes, not measured performance. Skipped database/golden suites remain unverified. Fiza will test preview; migration failures did not occur.