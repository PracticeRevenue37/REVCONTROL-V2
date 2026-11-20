# RevControl security policies

**Draft for counsel review** · 20 November 2026. Policy owner, approver and effective date remain unassigned.

## Current controls versus proposed procedure

This document describes source-supported controls and proposed operating procedures. It does not certify their deployed effectiveness. Reference `docs/SECURITY.md`, `src/start.ts`, `src/lib/mfa-policy.ts`, `src/backend/fns/_shared/security.server.ts` and the applied migration inventory; older prose may lag current code.

### Access and workforce

- Assign only necessary practice-owner/member, coder, sales or admin access. Staff two-step sign-in is mandatory; practice two-step is optional today. Never claim practice MFA is universally required.
- Require genuine server-verified sessions and existing tenant checks. Coders cannot use Organizations/admin/sales pages; the Organizations guard is applied, but genuine three-role acceptance remains outstanding.
- Proposed procedure: documented approval for new access; review quarterly and on role changes; revoke promptly at termination; record review evidence. Do not derive privilege from editable metadata or bypass MFA for tests.
- Existing sensitive operations require session-scoped fresh proof and activity logging. Password/lockout/session settings must be verified from installed policies rather than invented defaults.

### Data handling and endpoints

- Use synthetic records only while real uploads are OFF. Keep unapproved features OFF. Do not put patient details in chat, email, tickets, logs, analytics or CRM.
- Private upload objects remain sensitive even when selected fields use application encryption. Use approved devices, encryption, screen lock, endpoint management and restricted downloads; device-management deployment is not verified by app code.
- Keep secrets in server stores, never committed environment files or documents. Maintain restricted ownership and recovery access to encryption-key versions; never rotate away the only key capable of reading retained evidence.
- Mask default displays/exports; permit full notes only through authorized review paths. Do not weaken evidence logging to make downloads work.

### AI, email and vendors

- Only the existing authorized Tier 2 de-identification path may disclose notes to the approved AI provider. Pattern detection is not a counsel-approved de-identification finding. AI never supplies dollar calculations.
- Ordinary app emails contain no PHI or dollar figures. Keep booking to business-contact fields. BAA attachments use exact stored/hash-verified evidence. Paubox must not activate until a synthetic inbox test succeeds and contractual/domain prerequisites are verified; do not retry an uncertain send through Gmail.
- Proposed vendor procedure: maintain signed BAA/security review, service scope, retention, incident obligations and termination/export provisions for every PHI-accessing vendor, including runtime and connector transport. No vendor is approved merely because its product advertises HIPAA capability.

### Changes, monitoring and recovery

- Preserve the locked 13 checks, SQL/dollar math, existing RLS and Summit TEST golden 130 lines/$861.02. Show SQL/undo and obtain Fiza's explicit go before application. Publishing is a separate approval.
- Existing security headers, CSP nonce, rate buckets, queue deadlines, immutable audit chain and fixed error codes remain enforced. Automated offline tests do not replace real role/tenant or deployed-header acceptance.
- Approved alerts v2 adds summaries while retaining nine legacy kinds; event caps are hourly and standing reminder caps daily. Keep extended alerts default OFF. Alert receipt is not verified today.
- Retention/purge execution is held pending approved financial-preserving lifecycle and storage consistency. Do not describe the draft 90-day schedule as an operating deletion guarantee.
- Proposed backup procedure: daily review of recovery evidence, separate storage/key inventory, restricted backup access and periodic isolated restore drill. Cloud snapshots/export exclude object bytes and do not offer PITR; target production must verify PITR separately.

## Required records

Retain approvals, access reviews, training, vendor agreements, risk register, incident exercises, release/rollback evidence, restore results and hash-chain checks according to counsel's retention schedule. Store sensitive operational evidence outside public source control. Adoption requires named owners, staffing, training and documented approval; these procedures are not implemented merely by saving this file.