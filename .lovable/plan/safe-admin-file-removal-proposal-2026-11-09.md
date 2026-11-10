# Safe admin file removal — proposal

## Outcome

Add **Remove file and its data** under **Admin > Practices > [practice] > Uploads**. Only admins may authorize deletion; practice members, coders and sales cannot. The feature starts OFF under Product switches (`admin_file_removal`). Deletion is available for every practice plan when enabled; an optional re-audit still follows existing plan allowances.

Audit engine SQL, all 13 checks, dollar calculations and existing RLS stay unchanged. Summit remains golden-test-only: **130 lines / $861.02**.

## Preview and confirmation

1. Show filename, upload date, file fingerprint and counts for each affected record type. Distinguish **removed**, **retained because another file supplies it**, and **linked audits/reports marked superseded**. A ZIP preview includes its derived member files; removing one member does not delete retained siblings.
2. Include claims, claim lines, payments, denials, A/R, fee rows, staff/CPT-frequency inputs, findings, recovery items/events, appeals/attachments, chart notes, AI/QA reviews and related derived records where applicable. Do not show patient data.
3. Completed audits show: **“Superseded — source file removed.”** Keep safe historical aggregate totals unchanged; remove affected claim-level details and downloadable copies containing deleted data. Never rebuild an old report with new numbers. Offer an optional, separate queued re-audit.
4. Choose **Practice request**, **Wrong practice**, **Duplicate**, or **Other**. Other requires a short business-only note with server-side validation; no patient details.
5. Require the exact typed filename and a fresh authenticator code. Bind authorization to the selected practice/file and preview. If dependencies change, require a new preview rather than silently expanding deletion.

## Safe queued execution

- Queue one deletion job at a time using existing worker/lease patterns. Prevent conflicting ingestion, review, publication or reprocessing from recreating deleted rows. If the affected practice has active work, wait safely and refresh the preview before proceeding.
- Recheck tenant, dependencies and authorization inside a single database transaction. Delete only exclusive contributions, preserve shared inputs, invalidate affected derived results and mark linked finished reports superseded.
- The transaction writes actual counts and a durable storage-cleanup manifest, plus a hash-chained activity entry containing actor, time, fingerprint and reason. No filenames, contents or patient details in operational logs.
- After commit, remove source objects, affected chart-note objects and affected report/appeal PDFs. Failed storage removal retries without repeating database deletion. Display **“Records removed — storage cleanup pending”** until all objects are removed.
- Generate an authenticated admin-downloadable **Deletion receipt** PDF containing only actual removed counts and completion date. It is available only after cleanup succeeds; downloading it is activity-logged. No automatic email or CRM disclosure.

## Tables and technical scope

Add only:

- **`file_data_contributions`**: organization/file-scoped normalized contributions, canonical keys, source precedence and parser version, with any necessary source values encrypted through the existing PHI pipeline. Capture losing overlapping candidates too: links alone cannot restore values overwritten by the removed file. On deletion restore the retained winner using unchanged ingestion precedence, not new audit math. Reconstruct older contributions in bounded queued work from retained files and mappings without changing current inputs; block deletion if provenance or retained values cannot be proved.
- **`file_deletion_jobs`**: request/actor, fingerprint, validated reason, preview signature/counts, job status/lease, actual removed counts, storage manifest/retries and optional re-audit reference. Reuse this row for receipt data rather than adding a receipt table.

Use additive metadata on existing files/reports only where needed to enforce pending-removal and source-removal status; retain existing RLS unchanged. Every new public table gets explicit grants and per-role policies: admin-authorized access, denied practice/coder/sales access, and narrowly scoped worker operations. New actions use existing verified-session/fresh-two-step guards and database authorization, not browser permissions. Schema changes use one complete migration and a byte-identical numbered source mirror; show SQL with implementation.

Existing whole-practice purge deletes storage first and is not suitable for this file-specific transaction. Leave it untouched; reuse only safe shared helpers.

## Pages and files to change

- **Admin practice detail / Uploads:** removal action, preview/confirmation dialog, queued progress and receipt download; reuse existing modal, inputs and buttons.
- **Admin Product switches:** add the default-OFF switch through the existing system.
- **Existing practice/admin report and report-history views, print/PDF/download paths:** consistent superseded warning and no deleted claim-level details in browser responses or old exports.
- **Existing ingestion, review/publication guards and queue worker:** per-file contributions, retained-winner restoration, conflict checks and deletion/storage retry steps. No new independent recurring polling service. Do not reuse the current practice `delete_file` unchanged: it can remove retained-file payments and leaves some sampled claims behind.
- **Project record and backend rules:** switch, safe deletion semantics, operational limits and test prerequisites.

All affected screens use existing design components, all three themes and 390/1024/1440px checks.

## Tests

- Synthetic exclusive-source removal: every derived row and associated object is removed; counts match the receipt.
- Retained shared source: deleting file A keeps rows supplied by file B and restores B's correct payment/claim values where A had overwritten them, including CSV/835 overlap; unrelated rows in the same practice and all other practices remain unchanged.
- ZIP parent/member and chart-note-only removal; historical provenance missing fails safely.
- Admin-only access, fresh-code requirement, exact filename, feature OFF and stale-preview rejection; direct unauthorized calls fail.
- Transaction failure rolls everything back; storage failure keeps retry state; retry is idempotent and cannot claim completion early.
- Concurrent ingestion/review/publication cannot recreate removed data; optional re-audit respects plans and runs separately.
- Completed report aggregate totals remain unchanged; deleted details disappear from API responses, history, PDFs/exports and receipts.
- Hash-chained log contains required fields without patient content.
- Extend **SQL isolation matrix** for both tables and every new callable function; run it plus the golden **130 lines / $861.02** regression and the full automated suite.
- Synthetic admin browser journey, mobile/theme and accessibility checks.

## Prerequisites and limits

No disposable database/API test targets or Docker are configured in this workspace. Destructive deletion, isolation and golden database tests must run on an isolated synthetic test stack before live schema deployment; never substitute the live database. Unit tests alone will not be reported as proving deletion safety.

An application deletion receipt cannot certify removal from provider backups or revoke copies already downloaded. Do not retain PHI inside historical report snapshots merely to preserve totals; keep numeric-only history. Any backup-retention requirements need separate confirmation before calling this a complete HIPAA deletion process.

**Approval requested:** approve this plan with **“go”**. No application code, database changes, deletion, AI calls or publishing will occur before approval; live deployment remains blocked until isolated tests can be run.
