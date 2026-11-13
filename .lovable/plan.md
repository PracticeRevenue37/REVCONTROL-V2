# Transactional emails and safe admin preview

## Scope
Confirm the six requested email families: welcome, signed BAA copy, upload problem, published report ready, Tier 2 encounter list, and upload reminders at 2 and 5 days. All six templates already exist; reuse them rather than introduce a second email system.

## Changes after approval
1. Trace each existing event through queuing, rendering and sending. Record whether it meets the intended moment: account confirmation, signed BAA with verified stored PDF, upload failure or required mapping, report publication, completed Tier 2 list, and no-upload reminders after 48 and 120 hours. Separate confirmed code behaviour from unverified hosted delivery.
2. Repair any code-only timing or rendering gaps. Preserve grouped upload notifications, deduplication, BAA hash verification, staging email allowlists and existing publication gates. Patient names, identifiers, dates of birth, chart text, claim details and dollar amounts must not appear in subjects, HTML or plain text; the Tier 2 list remains inside the secure portal.
3. Reuse **Admin settings > Email preview**. Make this preview screen non-sending by removing its send action; show all requested emails using fictional data, including separate 2-day and 5-day reminder examples. Keep HTML and plain-text previews and match the server's actual rendering, including the BAA body. No real agreement attachment or patient data is loaded.
4. Save a concise coverage table with trigger, timing, privacy safeguards, test result and remaining delivery limitations.

## Automated checks
- Offline tests for all six families in subject, HTML and plain text, including adversarial synthetic patient fields and filenames.
- Synthetic timing tests for 48-hour and 120-hour boundaries, stopping reminders after upload, duplicate prevention and read failures.
- Mocked delivery tests for BAA attachment verification and eligible outbox dispatch; do not send email.
- Synthetic admin preview checks at 390, 1024 and 1440 pixels, keyboard labels and absence of any sending request. Run relevant tests and the full offline suite, reporting pass/fail/skipped counts.

## Technical scope and boundaries
- Existing shared renderer: `src/lib/email-templates.ts`.
- Existing send/reminder code: `src/backend/fns/send-email.server.ts`, `daily-jobs.server.ts` and related delivery safeguards only where necessary.
- Existing admin preview: `src/components/admin/EmailPreview.tsx`, reached through the existing protected Admin settings screen; no new route required.
- Existing tables reviewed: `email_outbox`, `profiles`, `baa_agreements`, `files`, `audit_runs`, `reports`, `organizations`. **No tables added, no SQL applied, no RLS changes.**
- If an event requires a database trigger correction, show the exact proposed SQL and stop that part for separate backup and SQL approval. Do not replace it with a duplicate code emitter.
- Real uploads were read as OFF. Recheck before implementation. No live test writes, AI calls, retries of existing emails, sending-configuration changes, audit-engine/math changes, homepage/theme changes or publication.

## Limitations
Template existence does not prove live delivery. Hosted scheduling, current trigger installation and provider acceptance remain unverified unless read-only evidence is available; end-to-end sending requires the separate approved test project. New preview functionality must follow the existing default-OFF product-switch convention; if it requires SQL, present that dependency rather than applying it.