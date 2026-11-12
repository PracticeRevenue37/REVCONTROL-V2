# BAA attachment safety — code only

## Changes
- `src/backend/fns/send-email.server.ts`: removed latest-agreement fallback and PDF rendering. Requires queued agreement ID, organization, signed record and PDF path; attaches only verified stored bytes. Attachment failure marks the outbox row failed, increments attempts, records a fixed error code and queues an admin alert through the existing mechanism. Provider calls are skipped even if alerting fails.
- `src/backend/fns/baa-pdf.server.ts`: shared private-bucket/path checks, PDF parse/nonempty/10 MiB limit and SHA-256 verification against `baa_acceptance_details.pdf_sha256`.
- `src/backend/fns/baa-download.server.ts`: new storage records the uploaded PDF hash using the existing column and checks write results. Uploads do not overwrite; subsequent downloads verify and reuse the existing stored file without rendering or changing its hash.
- `tests/baa-email-delivery.test.ts`, `tests/baa-download.test.ts`: exact-byte attachment, missing/invalid/mismatched evidence, admin alert failure, other-template preservation, hash recording and immutable-download tests.
- `AGENTS.md`: shared signed-PDF verification rule.

## Concrete before/after
| Before | After |
| --- | --- |
| Missing queued agreement ID selected latest agreement | Missing/invalid ID fails `BAA_AGREEMENT_MISSING` |
| Email rendered a fresh PDF | Email downloads the exact recorded path and verifies stored bytes |
| PDF exception logged then provider still called | Email marked failed; admin alert queued; provider never called |
| Download overwrote PDF with `upsert: true` | `upsert: false`; existing stored PDF is verified and reused |
| PDF hash not recorded | New storage records exact-byte SHA-256 in existing column |

Error codes include `BAA_AGREEMENT_MISSING`, `BAA_PDF_READ_FAILED`, `BAA_PDF_PATH_INVALID`, `BAA_PDF_HASH_MISSING`, `BAA_PDF_LOAD_FAILED`, `BAA_PDF_INVALID`, `BAA_PDF_HASH_MISMATCH`. No signer fields, addresses, PDF contents or secrets are logged.

## Verification
- Focused BAA suites: 31 passed.
- Full Vitest: 948 passed, 14 skipped, 0 failed.
- Bun: 6 passed, 5 skipped, 0 failed.
- Python: 6 passed, 0 failed.
- Combined: **960 passed, 19 skipped, 0 failed**.
- Latest automatic preview check at 12:12:57 UTC: **build OK**. An intermediate query-builder error was corrected before the successful checks.
- All email/storage interactions were synthetic mocks. No live worker, provider send, database mutation, storage mutation, migration, resend or publication was performed.

## Provider setting names only
`EMAIL_PROVIDER` selects the provider. `EMAIL_FROM_ADDRESS` selects the sender address; `EMAIL_FROM_NAME` selects display name. Legacy fallback: `EMAIL_FROM`. Provider credential names: `RESEND_API_KEY`, `POSTMARK_SERVER_TOKEN`, `GOOGLE_MAIL_API_KEY`, and `LOVABLE_API_KEY` for connector-backed providers. Active published values remain unverified; no configuration was changed or exposed.

## Open risks
The existing agreement `1f3815c9-4432-4b20-a920-8bf6d2088285` has no recorded PDF hash (read-only check). The new worker will fail safely rather than infer/backfill that evidence. Existing PDFs without recorded hashes cannot pass the new verification, including downloads; repair requires separate verification and approval. Existing incomplete storage attempts are not silently overwritten or repaired.

The scheduler still runs published code until Fiza publishes; this task neither pauses it nor changes email 2186. Actual signed-PDF/provider delivery is untested. Five staging golden tests and fourteen existing Vitest checks remain skipped.