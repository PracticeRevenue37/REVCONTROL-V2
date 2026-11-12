# BAA email: exact stored attachment only

## Changes
- Change `src/backend/fns/send-email.server.ts` to require the queued agreement ID and organization, read that agreement's recorded PDF path and `baa_acceptance_details.pdf_sha256`, and download the private stored PDF. No latest-agreement fallback and no PDF rendering in the email worker.
- Verify the path belongs to that exact agreement, the downloaded file is a nonempty PDF, and its SHA-256 matches the recorded hash. Attach those exact bytes only.
- On missing agreement, missing file/hash, read failure, invalid PDF, or hash mismatch: do not call the provider; mark the queued email failed, increment its attempt count, record an allowlisted error code, and queue a content-free admin alert using the existing alert mechanism. Keep existing retry limits. Alert failures must not permit sending.
- Update the existing PDF-storage code in `src/backend/fns/baa-download.server.ts` to record the uploaded bytes' SHA-256 in the existing acceptance-details column, checking write errors. Reuse an existing stored PDF instead of overwriting it during later downloads; refuse mismatched existing hashes.
- No schema changes, migration, provider changes, live record repair, sends, resend, or publication.

## Important current finding
Agreement `1f3815c9-4432-4b20-a920-8bf6d2088285` has a stored PDF but **no recorded PDF hash**. The new worker will fail safely for this email. Do not silently backfill its hash during email processing. Repairing this existing record needs separate approval after verifying the stored agreement PDF.

## Synthetic tests
Update `tests/baa-email-delivery.test.ts` and the existing BAA-download tests to assert:
- Matching hash sends exactly the stored PDF bytes, without rendering.
- Missing/incorrect agreement ID, cross-organization path, missing hash/file, download failure, invalid/empty PDF and hash mismatch each block provider calls and record failure.
- Admin alert is queued on attachment failure; alert failure never enables delivery.
- PDF storage records the bytes' correct hash; existing downloads preserve stored bytes and recorded hashes.
- Other email templates remain unchanged.
Run focused tests, then the existing full suites with their intended runners; inspect automatic build results. All providers and storage operations are mocked; no live worker invocation.

## Provider setting names
The app selects its provider using `EMAIL_PROVIDER`. Sender address uses `EMAIL_FROM_ADDRESS`, with `EMAIL_FROM_NAME` for its display name; legacy fallback is `EMAIL_FROM`. Provider credentials are selected through `RESEND_API_KEY`, `POSTMARK_SERVER_TOKEN`, or `GOOGLE_MAIL_API_KEY` (and `LOVABLE_API_KEY` where required). Published provider/sender values remain unverified; no values will be exposed.

## Release risk
Until Fiza publishes, the active scheduler still runs the old attachment behavior. This code-only task will not pause that scheduler or change email record 2186.