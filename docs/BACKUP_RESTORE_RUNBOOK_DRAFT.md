# Backup and restore — legal-review draft

10 November 2026. No backup, restore, SQL application or storage download performed by this document. Owner must approve RPO/RTO from a measured rehearsal; no recovery-time guarantee is invented.

## Before a database change

1. Obtain the latest **actual UTC backup date/time** and successful status from the authorized backup service. Placeholder text is not evidence. Record target reference privately, timestamp, backup ID, method, checksum/size where available and authorized owner.
2. Preserve complete schema/data/function definitions, grants/policies, migration journal and configuration state. Protect secrets separately in the authorized vault; never print them into rollback SQL or chat.
3. Inventory/download storage separately: database backups do not normally include object bytes. Preserve private bucket configuration, object manifests/checksums, note/report/BAA artifacts and encryption key IDs. Protect the required key versions without putting key values in the inventory.
4. Preserve the application release, worker/scheduler compatibility and exact approved SQL/rollback. Capture financial/report/payment/event fingerprints and safe aggregate counts before changes.
5. Show complete SQL, rehearse in disposable infrastructure and obtain explicit SQL go; remain held if any prerequisite is missing.

## Isolated restore rehearsal

1. Provision a separate approved synthetic-only target; verify its reference and app/backend pairing before any write. Never fall back to live if setup fails.
2. Keep real uploads/features/offsite email/CRM disabled. Restore only authorized synthetic material in this development setting; a production-PHI restore belongs exclusively to separately BAA-covered infrastructure and authorized operators.
3. Restore schema/data in the documented provider-supported order; restore private objects and required key versions securely. Preserve audit chain; never erase/rewrite events to force a passing check.
4. Verify migration parity, function/ACL fingerprints, object checksums/counts, all stored report dollars, claims/remits/appeals/payment/recovery relationships and no silent cascades.
5. Run disposable RLS/golden tests with the fixture's real isolated DB clock; run normal authenticated staging signup/sign-in/upload/report/PDF/QA and recovery evidence readback. Reapply any applicable legal hold/deletion/tombstone history before reopening access.
6. Record restore start/finish UTC, success/failure, safe discrepancies and measured RPO/RTO. Destroy only the isolated rehearsal resources through verified scoped cleanup after authorized evidence retention.

## Failed change / rollback

Stop dependent jobs immediately. Use only the exact approved rehearsed rollback, preserving audit/payment history. A function snapshot is not a full schema/data/storage rollback. Restoring old destructive routines can reintroduce hazards: keep deletion/purge held. Repeat the failed checks and report actual outcome; no promise of automatic rollback without a complete safe file. References: `PENDING_SQL_REGISTER_2026-11-09.md`, `docs/rollback/` (relative repository path), `CI_ACCEPTANCE.md`.
