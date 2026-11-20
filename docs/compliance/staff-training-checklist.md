# RevControl staff training checklist

**Draft for counsel review** · 20 November 2026. Proposed curriculum; completion has not been recorded.

Record employee, role, trainer, course/version, date, exercise evidence and sign-off in restricted workforce records—not this public source file. Appoint an owner and train before access, after material changes and at a counsel-approved refresher cadence.

## All staff

- [ ] Identify PHI in claims, remittances, raw uploads, chart notes, exports and backups; distinguish business contacts from patient information.
- [ ] Use synthetic records only while uploads are OFF; do not use patient data to test a change or paste it into Audit Guide, support, AI chat, email, logs or CRM.
- [ ] Use approved devices, screen locks, secure storage and individual accounts; recognize phishing and never share keys/passwords/recovery codes.
- [ ] Demonstrate authenticator sign-in, session expiry, sign-out and incident reporting; know practice MFA is optional today, but staff MFA is mandatory.
- [ ] Report suspected disclosure immediately through the restricted incident channel; preserve evidence and do not attempt cleanup or external notification.
- [ ] Explain that masking, encryption and pattern filtering are controls, not a blanket HIPAA guarantee.

## Practice support / sales

- [ ] Access only authorized business/assigned-practice views; do not ask for PHI in booking or support requests.
- [ ] Use `info@revcontrolai.com` for ordinary support without sensitive attachments; know existing sign-in email delivery is separately controlled.
- [ ] Explain estimates versus cash recovery and published versus draft reports; promise neither a reimbursement amount nor a legal determination.
- [ ] Show approved export-help guides and keep “Draft - steps may vary by version”; check system version, permissions and button labels.

## Coders

- [ ] Demonstrate assignment-scoped QA and refused admin/sales/Organizations access with a genuine test session.
- [ ] Review authorized notes only, verify exact visit/code/unit evidence, and document edit/reject reasons; never infer AI answers are verified.
- [ ] Keep all 13 audit checks and dollars unchanged; v4 remains active and v5 is not an approved replacement.
- [ ] Use the existing approved Tier 2 de-identification route only; never upload a note to a different AI service or a personal tool.

## Administrators / engineering

- [ ] Verify fresh proof for sensitive changes and immutable activity evidence; review least privilege, assignments, offboarding and vendor access.
- [ ] Show SQL/undo and obtain explicit go; publication is separate. Keep new switches OFF unless separately approved.
- [ ] Understand alert v2 hourly-event/daily-reminder caps, queue/deadline behavior and why unknown errors must remain visible.
- [ ] Explain daily database snapshots versus PITR and separate storage/key backups; complete a timed isolated restore.
- [ ] Run synthetic tenant/role controls, safe hold-only queue load and cleanup rehearsal without bypassing RLS, upload gate or immutable logs.
- [ ] Know unresolved launch gates: safe retention, elevated grants, genuine role/journey tests, vendor agreements, production runtime approval and target High Compliance settings.

## Completion gate

- [ ] Trainee passes scenario-based assessment and acknowledges policies.
- [ ] Supervisor validates least-privilege role and incident contact knowledge.
- [ ] Privacy/security lead signs readiness; unresolved failures block access or require documented restrictions.

No course attendance, assessment, signed acknowledgment or staff access review was performed by saving this checklist.