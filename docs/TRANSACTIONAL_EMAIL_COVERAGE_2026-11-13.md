# Transactional email review — 13 November 2026

## Outcome
All six requested email families already existed. The existing admin preview is now preview-only: **Admin settings > Email preview**. It contains the six families, separate 2-day/5-day reminder choices, the Tier 2 report-ready variant and existing other templates. HTML and plain text use the shared renderer. Preview links use `https://example.test`; they are fictional, not production links. No real PDF is loaded or sent.

No database changes, SQL, secrets, provider configuration changes, AI calls, email sends, live retries, publication, audit math or engine changes. Real-upload switch read OFF twice. Installed trigger/function definitions and schedule metadata were inspected read-only, never exercised against live practices.

## Coverage and timing

| Family | Installed event / code | Timing and privacy result |
| --- | --- | --- |
| Welcome | `profiles_email_welcome` after practice-owner profile insertion; `welcome:<user-id>` dedupe | Signup currently queues before confirmation. **Code correction:** sender reads the queued user's verified `email_confirmed_at` and keeps unconfirmed mail pending without consuming attempts. Sends only after confirmation on the next dispatch. Free-form name/practice text is discarded. |
| BAA copy | `baa_email` after signed agreement insertion; `baa:<agreement-id>` to signer | Sender verifies explicit agreement ID, org, private bucket, exact PDF path and recorded SHA-256 before attachment. Missing/not-yet-stored PDF blocks dispatch, retains bounded retries and alerts. Body excludes signer metadata; attachment is the existing signed legal agreement, not patient records. |
| Upload problem | `files_email` on transition to `failed` or `needs_mapping`; top-level files only | Existing grouping delays first message 2 minutes, extends batching up to 30 minutes, holds follow-up until 30 minutes after last send, caps 5 per rolling 24 hours. Actual arrival waits for dispatch. **Correction:** numeric count/total/follow-up now survive the sender projection; free-form file labels and other metadata do not render. |
| Report ready | `reports_email` on first non-null publication time | Not queued while unpublished; dedupe `report:<run-id>`. Correct Tier 1/Tier 2 template. Only a secure portal link, no findings, dollar amounts or patient information. Republished versions retain existing per-run dedupe behaviour. |
| Tier 2 list | `runs_email_sample` after inserting Tier 2 `awaiting_notes`; `sample:<run-id>` | `request_tier2` calls `create_sample` in the same database transaction; zero encounters raises and rolls back the queued email too. Therefore queued mail becomes visible only with a committed list. Email includes no encounters, identifiers or notes; list remains inside the portal. |
| Upload reminders | Hourly `queueUploadReminders`; keys `reminder:<org>:2` and `:5` | **Correction:** 48-hour/120-hour inclusive boundaries, one current milestone per tick, existing database unique dedupe, failures do not masquerade as no files. Any uploaded file stops new reminders; sender rechecks immediately before dispatch and skips a stale queued reminder. Both milestones intentionally share the same template. |

All seven rendered variants (six families plus Tier 2 report-ready) ignore free-form practice/name/upload metadata. Only validated positive integer upload counts and fixed workflow status/follow-up values enter these templates. Existing outbound disclosure guard checks subject, HTML and plain text; existing staging allowlist remains enforced by the provider helper. Partner branding remains validated by the existing brand validator, not derived from uploaded documents.

## Schedule evidence and limitations
Read-only schedule metadata lists active `rcm-hourly` at **17 minutes past every UTC hour**. No frequent email schedule is listed. Legacy schedules expose no target metadata; this listing alone does not prove the hourly callback reaches the currently published sender or that the provider accepts messages. Reminder eligibility is 48/120 hours, but dispatch is at a later scheduler tick, never promised at the exact second.

**Live delivery is not certified.** Code-only changes are not published; provider/domain/sign-in-email configuration and inbox delivery were not tested. A full synthetic signup→confirmation→welcome / BAA attachment / upload / publish / Tier 2 / reminder exercise remains blocked on the separate staging project and allowlisted inbox. No production test records were created. Scratch-Postgres and other suite prerequisites remain skipped, not counted as passing acceptance.

Remaining inherited limitations: at most 3 failed delivery/BAA verification attempts; missing PDF can exhaust retries before the stored proof is available; unconfirmed welcomes remain in the oldest-first 50-row batch and can delay later emails if many accumulate. Dispatch also has no atomic outbox claim for concurrent workers. These queue redesigns are not silently changed in this code-only task. Files arriving between the final upload read and provider dispatch remain a narrow unavoidable race without transactional delivery reservations.

## Files changed
- `src/lib/email-templates.ts`: bounded transactional inputs.
- `src/backend/fns/send-email.server.ts`: grouped fields, confirmation gate, stale-reminder skip, explicit outbox read error.
- `src/backend/fns/daily-jobs.server.ts`: testable reminder queue, milestone boundaries, fail-closed reads.
- `src/components/admin/EmailPreview.tsx`: requested named examples, fixed fictional links, no sending action.
- `tests/transactional-email-timing.test.ts`, `tests/transactional-email-dispatch.test.ts`: synthetic privacy, milestones, eligibility, grouping and errors.
- `src/lib/AGENTS.md`, `src/backend/fns/AGENTS.md`: scoped architecture rules.
- `roadmap.md`, this review: scope and acceptance record.

SQL to run: **none**. New secrets: **none**. This reuses and restricts an already installed admin preview rather than introducing a new feature/switch.

## Verification
- Focused synthetic tests initially: **73 passed, 1 skipped**; added one outbox-failure test subsequently (final counts below).
- Final full offline suite: **1,158 passed, 14 skipped**, 167 files. All 26 new synthetic tests passed; preview build OK.
- Synthetic localhost admin: 7 requested choices × 390/1024/1440 widths; HTML and plain-text readback, no sending requests, no overflow or runtime errors. Screenshots inspected at 390 and 1440. Hosted authentication not certified; all account/data traffic intercepted with synthetic fixtures.
- Homepage and protected admin settings content routes have app-specific metadata; no new route was added. Existing redirect/layout-only routes were inspected and left unchanged.