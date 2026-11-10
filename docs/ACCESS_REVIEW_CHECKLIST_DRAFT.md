# Access review — legal-review draft

10 November 2026. Security owner must approve review cadence and account inventory; no patient data or credentials in this checklist. Review before launch and after staff/vendor/role changes, with recurring dates assigned by the owner.

## Checklist

- [ ] Export an authorized restricted account/membership inventory; identify owner, role, practice/group/partner scope, active state and business need.
- [ ] Confirm inactive users lose sessions/access immediately; excess seats after downgrade retain data but are not silently deleted.
- [ ] Confirm staff mandatory MFA and normal practice MFA preference. Test owner API key creation, exports and PHI downloads require server-verified two-step and fresh proof where required; no client-only privilege checks.
- [ ] Check admin/coder/sales/practice/group/partner permissions against current intended policy. Group/partner summaries remain published-only; no PHI expansion.
- [ ] Verify API credentials' hashes/scopes/expiry/rotation/revocation without exposing values. Review vendor/support access and outbound webhook destinations.
- [ ] Revoke unnecessary access using the existing authorized action, recording reviewer/time/reason in the hash-chain log. Never edit or erase the log.
- [ ] Run disposable per-role RLS/storage/RPC tests and known-leak negative control. Verify authentic staging multi-tenant positive and refusal flows.
- [ ] Review PHI view/download audit events, session termination and expired-proof refusals. Logs/exports contain only permitted minimal data.
- [ ] Record each exception with business owner, expiry and remediation; do not treat untested access as approved.

## Review record

Restricted record fields: UTC date, reviewer, safe role/count scope, permission changes, evidence links, exceptions and approver. Store identifiable account lists in the approved private store, not in this repository. Supporting evidence: `CI_ACCEPTANCE.md`, `SECURITY.md`, `PENDING_SQL_REGISTER_2026-11-09.md`. Full production role acceptance has not been run in this task.
