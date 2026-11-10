# Uploads over 50 MiB — design only

Status: not implemented. Current 50 MiB limit stays unchanged. No switches, storage policies, schema, parser or engine changes are authorized by this document.

## Proposed workflow

1. Owner starts an upload under the existing practice, BAA, plan/limit and uploads-open checks. Server reserves the total declared size; no anonymous multipart session.
2. Transfer bounded private parts with ordinal, size and SHA-256 checks. Signed part capabilities are practice/session scoped and expire within five minutes. Resume reads only acknowledged parts; replay of the same hash is idempotent, conflicting content fails closed.
3. A queued finalization job verifies contiguous parts, total size and whole-file hash before any import. The browser's claimed hash is never trusted without server verification.
4. Scan/decompress incrementally under compressed/uncompressed byte, entry-count, nesting, compression-ratio and memory budgets. Reject scripts/macros/encryption/unsupported content using the current content checks. A ZIP bomb never creates audit rows.
5. Feed validated records into the existing parse/mapping/provenance pipeline in bounded batches. Stage privately; publish parsed inputs atomically only after complete validation. Failed or overdue attempts cannot complete late or retry on the same immutable attempt.
6. Keep one heavy ingestion job active per practice through the existing queue. Never parse the entire file in the browser or inside a page request. Engine calculations and report math remain untouched.

## Persistence and security proposal

Future upload-session/part/staging records need explicit tenant and role authorization, deny-by-default grants, isolation-matrix coverage, expiry, cancellation and hash-chain activity events. Exact SQL and rollback must be reviewed separately after a verified backup. Do not reuse the proposed soft-delete RPC as audit exclusion; financial evidence and shared-source provenance remain protected.

Raw parts are quarantined in private storage; no note/file text, filenames containing identifiers, signed URLs or account numbers in logs, email, AI or CRM. Record fixed codes and numeric progress only. Existing plan bytes/active-upload quotas apply to reserved and received bytes, including parallel sessions.

## Recovery and limits

Use a distinct attempt per restart, bounded per-part retries with backoff and a finalization deadline. Persist progress before releasing the job lease. Cleanup is queued and tenant-scoped; expiry cleanup may remove abandoned unimported parts only, never financial history. An operator must approve final size, part size, timeout and retention values after staging resource measurements; this design does not invent production limits.

## Required acceptance before implementation is enabled

- Resume after network loss; same-part replay; conflicting replay; out-of-order/missing/corrupt parts.
- Cross-practice/session signed-URL refusals and concurrent quota reservation.
- ZIP bombs, scripts/macros, malformed X12/CSV/PDF and compression boundaries.
- Cancellation/deadline races, storage cleanup retries and no late completion.
- Peak memory and queue fairness on large synthetic files; no full-buffer assembly.
- Exactly-once canonical import, unchanged baseline parser output and golden dollars.
- Phone/tablet/desktop progress, keyboard access and screen-reader announcements in existing themes.

Blockers: covered external PHI hosting, isolated staging measurements, provenance-safe import/financial lifecycle review, exact SQL/rollback, backup and SQL go. No build, limit increase or real-data trial has occurred.
