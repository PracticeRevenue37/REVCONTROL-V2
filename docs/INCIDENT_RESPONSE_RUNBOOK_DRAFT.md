# Incident response — legal-review draft

10 November 2026. Not legal advice. Incident commander, privacy/legal contact and on-call deputies must be appointed; no contact details invented. Synthetic-only until the hosting/vendor boundary in `HIPAA_RISK_ASSESSMENT_DRAFT.md` is resolved.

## Immediate response

1. Open a restricted incident record with UTC detection time, reporter, fixed error code, affected service and safe aggregate scope. Do not copy notes, patient identifiers, keys, request bodies or raw provider errors into tickets/Sentry/email/Zoho.
2. Classify suspected unauthorized disclosure, account compromise, integrity loss, unavailable service or vendor failure. A credible PHI exposure goes immediately to the privacy/legal lead; do not wait for a financial estimate.
3. Preserve append-only audit-chain evidence, safe request/job IDs, release version and configuration fingerprints. Capture sensitive evidence only in an approved restricted evidence store, never chat or this repository. Do not reset logs or delete affected records.
4. Contain only with an authorized, logged action: stop new real uploads, disable the affected feature, revoke compromised sessions/keys or hold a queue. Avoid broad destructive resets. Record who/when/reason and scope; switching a feature off does not remove already exposed data.
5. Verify isolation and preservation before repair. Rehearse SQL/rollback in a disposable target; production changes require reviewed complete SQL, valid backup evidence and explicit SQL go. Never use failed staging as permission to test live.

## Investigation and recovery

- Identify first/last affected UTC time, organizations and operation types using authorized, minimal queries. Distinguish suspected from confirmed exposure; preserve uncertainty.
- Compare the deployed release, vendor status, configuration changes and sanitized error stages. Do not attribute an actor without retained evidence.
- Validate restore or corrective action in isolation: all financial totals, payments/events, row fingerprints, private storage and role boundaries. Use `BACKUP_RESTORE_RUNBOOK_DRAFT.md`.
- Resume only after security/privacy approval and the failed acceptance check passes. Observe an actual subsequent queue/hourly run in a staffed session; no unattended monitoring is implied by an agent reply.
- Legal/privacy decides notification recipients, content and applicable HIPAA/state/contract deadlines. Do not hardcode an assumed deadline or send notices automatically from this draft.

## Closure evidence

Record cause, containment, disclosure assessment, retained evidence locations, tests/rollback outcome, approved communications and unresolved risks. Assign corrective owners/dates and conduct a review. Preserve the incident record under the legally approved security-record schedule, not by deleting it with raw upload retention.
