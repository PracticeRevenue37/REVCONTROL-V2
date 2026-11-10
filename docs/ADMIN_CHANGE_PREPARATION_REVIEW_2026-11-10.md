# Admin change safeguards — preparation, NOT ready to apply

Storage metadata result: **0** uploads-bucket objects created between 16:29:00 and 16:34:59 UTC. No contents opened. Real uploads confirmed OFF.

## Prepared
- Opening form: written reason, unchecked BAAs/legal confirmations and authenticator-only challenge. Emergency OFF has no readiness checklist and remains usable through the existing path while SQL is absent.
- Reason fields/reviewed RPC callers for global engine settings, retention and feature flags; dedicated upload switch removed from generic engine editing.
- Proposed SQL: `docs/ADMIN_CHANGE_SAFEGUARD_PROPOSED_2026-11-10.sql`; undo: `docs/rollback/2026-11-10_admin_change_safeguard_undo.sql`.
- Hash-covered JSON change envelope goes inside the existing hashed action, preserving historical hashes. Per-admin safe notifications are queued transactionally for OFF-to-ON. Sensitive-key values redacted; do not put PHI or secrets in reasons.
- Corrected ledger undo procedure: `docs/SUMMIT_LEDGER_CANONICAL_ROLLBACK_2026-11-10.sql`; live review function+ACL capture: `docs/rollback/2026-11-10_ledger_current_review_undo.sql`; immediate-before-apply capture query: `docs/rollback/2026-11-10_ledger_apply_capture.sql`.
- Canonical snapshot proposal now has reset_id in its key and every snapshot insert. Original historical archive remains intact.

## Blocking issues — do not apply SQL yet
- "Every admin setting" also includes plans, upload/recovery limits, rules/templates and organization settings. These other writers/callers and their before/after logging are not yet integrated.
- Control Center chat toggle and staging setup still write global settings directly. The proposed fail-closed trigger would reject these writes until an attributed audited path is prepared. Overturn-rate approval also writes engine_settings and needs explicit reason propagation. No bypass exception is silently granted.
- Reviewed RPCs do not exist live. New global-setting/flag saves currently fail closed rather than claim success; emergency OFF uses only the legacy false write. Backend transaction tests, all-admin inbox delivery and real signed-in browser acceptance not run.
- Client timestamp is only an extra freshness bound; server proof checks and one-use history enforce MFA, but fully operation-bound challenge issuance remains unfinished.
- Redaction policy needs an explicit safe configuration-field allowlist before approval, not name-pattern matching alone for arbitrary JSON.
- Ledger restore after a rebuild still needs full schema/dependency compatibility and per-row snapshot fingerprints checked; current undo checks counts/dollars/current-state hash but is not rehearsed.
- Application-time live definition/ACL capture is mandatory; today's review capture is not a substitute. Rehearsal remains approval-gated.

## Tests
- Focused: 14 passed.
- Correct runners: Vitest 809 passed / 4 skipped; Bun 6 passed / 5 skipped; total **815 passed / 9 skipped / 0 failed**.
- Initial broad Vitest invocation hit 3 Bun-only import errors; rerun with those files on Bun passed. No test files removed or disabled.
- Changed-file lint clean; preview build OK. No Docker/DB acceptance, actual email delivery or signed-in visual acceptance claimed.

No SQL applied, switches changed, reports released or site publication performed. No secrets needed for this preparation.