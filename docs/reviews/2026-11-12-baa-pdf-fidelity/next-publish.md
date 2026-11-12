# Next-publication inventory and limits

Baseline: November10 recorded publication checkpoint `c625fd7b` (“Published compliance and checks”). The platform's exact deployed artifact identity was not exposed in that release, so this is checkpoint-based inventory, not independently proven live parity. `next-publish-files.txt` is the complete app/package/CI path list compared with that checkpoint.

## Application changes that will be served
1. **BAA:** approved 2026-11-10 text, current acceptance screen/handler, normalized NPI/Tax ID, canonical fingerprint, stored signed-PDF hash recording, immutable PDF reuse, exact stored-attachment verification, failed email/admin-alert handling, Unicode fonts, forgiving signature case/spacing.
2. **Chart review/AI:** shared bounded Claude transport retry, strict output/evidence handling, patient-status/report mapping and model execution changes supporting the tested v4 path; chart-review OFF switch skips AI and sends visits to coder review as unavailable. Publication does not activate a prompt or change persisted flags.
3. **Reports:** PDF/print corrections for verdict/grade wrapping, singular/plural and top-25 appendix, report-wording/status/patient mapping, summary-usage handling. Existing report data and audit math are not recomputed by publication.
4. **Appeals:** separate past-deadline amount, expired badges and generation warnings, good-cause wording that no longer falsely says late letters were submitted before deadline; shared aggregate presentation.
5. **LEIE and ingestion:** exact ordered header/strict row validation, business-row handling and sentinels, bounded error type/HTTP diagnostics, PM-aware mapping/input recognition fixes. Code is ready for separately approved reloads; publication is not a reload request.
6. **Review queue/admin:** release confirmation/“Keep unreleased” choice, safe prompt-activation refusal message, retention/settings RPC corrections, Control Center cost/usage/configured-rate/p95 display and admin change policy/safeguards. The confirmation is not a separate hard database hold.
7. **Portal and security UI:** all-width labeled drawer, distinct page icons, consolidated duplicate controls, two-factor badge behavior, alerts/Trends states, related tours/workspace styling and Turnstile retry recovery. Includes already-unpublished style changes; this task itself did not restyle the site.
8. **Enterprise:** code-level quarantine (`ENTERPRISE_AVAILABLE=false`), unavailable/read-only boundaries and email branding bypass. This is a code behavior change even though publication does not mutate a feature flag.
9. **Other shared files:** API/refusal handling, product-operation/call-request helpers, constants, assistant endpoint/import dependencies and existing generated database type updates from earlier work. See exact file list rather than assuming only BAA ships.
10. **Legacy backend source copy:** 60-second download-link change in `supabase-source/functions/get-download-url/index.ts`; that legacy source is not deployed as an app endpoint by publication.

## Repository-only changes
- Migration mirrors (including their renumbering), Drizzle SQL/history/snapshots already added by previous tasks, tests, tooling, docs, plans, CI configuration and synthetic fixtures are repository differences, not publication commands. Presence of SQL does not mean it still needs applying.
- This task modified only `supabase-source/migrations/` mirrors, not any applied folder. Existing CI separately copies these mirrors into a disposable/staging migration directory. **Risk:** a previously populated staging migration ledger using old offset names may treat renamed files as new; do not push/run the staging migration workflow against that ledger until it is reconciled. Fresh disposable application uses the same byte-identical order.
- No Terms/Privacy/disclaimer/overcoding lawyer-replacement task was resurrected. Chart-review v4 prompt text was not edited by this task.

## What publication does and does not do
**Publication itself does not** turn on real uploads, update persisted feature flags/settings, enqueue a LEIE reload, request an audit rerun, issue a release for `8af1b3f4`, requeue a sent email or apply the repo-only mirror SQL.

**Cannot honestly guarantee zero independent worker activity after publication.** Existing schedules call the newly served code:
- `daily-jobs.server.ts` calls `send-email` in frequent/hourly processing; `send-email.server.ts` selects due pending/failed rows with attempts <3, not sent rows. Email2186 is sent and excluded. Fresh check had no due eligible mail, but future queued mail can send/retry without another publication.
- The minute audit/chart workers process already-queued work; daily recovery can resume missing/stale work. They do not wait for a manual app publication approval.
- Monthly LEIE/manual refresh and minute staging workers remain separate. Fresh read found no active reloads; the next scheduled/manual request can still start one.
- Held report publication checks `run_hold_reason`; fresh `8af1b3f4` remains `qa_pending` with NULL report publication time. UI confirmation alone is not a guarantee against every other release path; an independent admin decision or worker with cleared holds can publish later.
- Email delivery is followed by recording success; existing processors do not atomically claim rows first. Concurrent processing or failed success persistence carries a duplicate-delivery risk for eligible messages, unrelated to publishing a sent row.

No schedules, job states, flags, reports, email records or stored PDFs were changed in this task. No email sent, provider test, reload, audit execution, SQL execution or publication invoked. Summit's existing PDF hash repair remains unapplied.