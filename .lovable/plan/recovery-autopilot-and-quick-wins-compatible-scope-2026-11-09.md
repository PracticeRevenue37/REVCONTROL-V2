# Recovery Autopilot and Quick Wins — compatible scope

## Review result

The uploaded specification describes an appeal-to-payment loop that already partly exists. Reuse Appeals, its event history, Recovery and 835 reconciliation rather than create a second ledger.

Two proposed behaviours are excluded because they conflict with standing rules:

- No overturn-rate feedback into denial-engine calculations, no new rate settings affecting audit dollars, and no changes to the 13 checks. Learned rates stay display-only.
- No manual “Post recovery” action as proof of actual recovery. Actual recovered cash remains supported by posted 835 evidence. A won appeal awaiting payment is not recovered cash.

No sales access to claim details, patient text, attachments or case-level financial data. No longer-lived attachment links or existing RLS changes.

## Build after go

### Quick Wins first

- Select up to five eligible, deterministic findings from existing report data, with verifiable counts and existing approved fix templates. Show fewer when fewer qualify; never invent filler.
- Exclude chart-review findings, compliance/exclusions, possible matches and estimate-only findings without concrete evidence. Do not reinterpret clinical screening as a guaranteed correction.
- Add a Quick Wins section to the shared web/print report presentation. Preserve every existing headline/bucket total, compliance section and finished report snapshot.
- Free users receive only safe titles, categories, counts and one-line fixes. Paid full-detail access stays behind existing server plan/privacy gates; use the existing Unlock/Talk to us flow.
- Verify the server Free-report sanitizer first; never return locked claim rows merely because a new section was added.

### Recovery presentation

- Extend the existing Recovery/Appeals screens using current statuses and events: identified estimate, submitted, awaiting response/payment, evidence-backed recovered amount and deadline.
- Reuse existing appeal generation, status transitions, payment reconciliation, limits and reminder jobs. Add only missing lifecycle presentation or bounded queued reminders proved absent during final scope review.
- Preserve current role restrictions and signed-download protections. No new free-text/attachment workflow or authoritative money field in this phase.
- Keep published reports immutable. Current recovery progress belongs in the live Recovery/ROI view, not a rewrite of an old report's totals.

## Tables, pages and server scope

- Reuse `appeals`, `appeal_status_events`, `recovery_ledger`, `recovery_events`, `findings`, `reports`, `fix_templates`, `feature_flags` and existing plan settings. No new `appeal_cases`, `appeal_events` or `overturn_rates` tables.
- Pages: shared report view/print renderer, `src/components/recovery/RecoveryLedger.tsx`, `src/components/appeals/AppealsWorkbench.tsx`, Admin Product switches. Preserve themes and 390px layout.
- Report server: `src/backend/fns/run-audit.server.ts`; inspect `report_free_view`/`report_for_viewer` before adding any new summary fields. If SQL changes are required, stop for backup confirmation, show the complete additive SQL and wait for a separate go. Existing RLS and engine functions remain locked.
- Two organisation-aware Product switches default OFF: `quick_wins` and `recovery_autopilot`. Respect existing plan entitlements and recovery/appeal limits.
- Keep Zoho unchanged in this phase. A later titles/counts-only handoff needs an explicitly reviewed allowlist; no dollars or patient data.

## Tests and acceptance

- Synthetic eligibility and exact count reconciliation; maximum five; no fabricated minimum; excluded categories never qualify.
- Free API response contains no locked rows or identifiers; paid drill-down retains existing authorization. Preserve totals and full compliance details in web/print.
- Existing appeal outcome → awaiting payment → 835-backed recovered path; never count a manual status or payer promise as cash.
- Default-OFF switches, plan limits, actor/event logs, deadline reminders without PHI/dollars in email, existing CRM privacy tests.
- Full unit suite and synthetic UI checks at 390/1024/1440 in all themes. Stop and report any failure.
- Disposable CI SQL isolation matrix and golden **130 lines / $861.02** before release. No production fixtures or unapproved database work. Recheck real-upload switch first; if ON, database work requires drafts/GitHub checks.

## Approval and exclusions

Wait for Fiza's **go** before implementing this scope. Any database change separately requires **backup done**, full SQL review and **go**. Never publish.

Not included: audit-rate feedback, manual recovery dollars, new attachment/OCR processing, automatic payer submission, duplicate ledger schema, new sales data access or CRM payload expansion.
