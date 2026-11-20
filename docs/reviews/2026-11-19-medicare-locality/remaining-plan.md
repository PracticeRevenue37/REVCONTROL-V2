# Remaining locality/OCR proposals — not implemented or applied

## OCR
Keep scanned-note processing OFF. Run self-hosted Tesseract in a private AWS Lambda/container worker with encrypted S3 scratch objects and the existing one-job queue; one bounded page batch per claim, no public OCR vendor and no page images to AI. Keep text PDFs on the existing path. High-confidence text plus claim-number agreement is required; low confidence/mismatch becomes Needs review. Reject unsupported/encrypted/oversized files before work and delete temporary images after the bounded retention window. No extracted text in logs/mail/error bodies.

Planning compute estimate: $0.00007–$0.00017/page ($0.07–$0.17/1,000 pages), excluding storage/network, engineering and review time; measured page duration/memory would replace this estimate. Tesseract has no per-page license fee. This is not a vendor quote or OCR-accuracy guarantee.

Real-patient OCR requires an executed AWS BAA, verified HIPAA-eligible services/region, covered app/upload/storage/backup hosts, least-privilege IAM, encryption/auditing and validated deletion. An Anthropic BAA alone does not cover the OCR host. Only the existing authorized de-identification path may pass extracted notes to AI; verify its current BAA/hosting independently. No real scan is authorized by this proposal.

## CMS import and mapping
The existing fix.sql/undo.sql remain untouched; they change the Medicare fallback and require separate go. `remaining-import.proposed.sql` and `remaining-import.undo.sql` add only a proposed release registry/staging/activation/mapping boundary on top of that unapplied foundation. No active rule, contract path, national rate table, Summit mapping or stored report is changed now.

One approved CMS quarter at a time. The release registry is deliberately EMPTY: require an independently reviewed official CMS URL, quarter, edition/basis, SHA-256 and exact row/key counts; do not invent a checksum. A server-only intake verifies admin/TOTP and downloads only the allowlisted HTTPS CMS file (redirects revalidated), checks raw bytes, parses fixed-width/CSV, validates leading zeroes, zero-vs-blank prices, CPT/modifier/setting/MPI and unique keys, and stages bounded worker parts. Browser callers cannot provide “verified” hashes or direct price writes. The final database transaction requires all parts and count/key parity before atomically replacing that one quarter, retaining prior quarter rows for undo. Audit only manifest hashes/counts, not claims or dollars.

Generate mapping candidates from ALL actual service locations and the matching official ZIP5/ZIP+4 crosswalk, never the billing office. Multiple/ambiguous localities stay unmapped. Candidate creation is service-only after verified import; admin confirmation requires current location fingerprint and fresh TOTP. The proposal records the previous mapping for rollback, logs confirmation and refuses stale candidates. Location changes cause the consuming lookup to invalidate the mapping until reconfirmed; no automatic Summit assignment.

Feature `medicare_locality_pricing` remains OFF/absent. Import/confirm alone must not enable it. Future audits only after separate switch approval; golden Blue Cross 130/$861.02, existing thresholds/reductions and all unrelated engines stay unchanged. Runtime/permission tests and actual CMS manifest validation are prerequisites, not completed work.

## Saved code outline (not imported by the app)
1. Existing Reference panel offers release selection only from the reviewed manifest, shows checksum and exact counters; intake uses verified admin/TOTP and a server-owned import job ID.
2. Existing bounded one-job worker processes source bytes/parts, hashes before parsing, fails the entire job on any duplicate/conflict/malformed row, and calls activation only when every part is complete.
3. Show proposed single-locality service-location mapping with source edition, verified ZIPs and stale/multi-location warnings; admin confirms explicitly; no inferred location fallback.
4. Tests: wrong URL/hash/quarter/count/duplicate; failed-last-part leaves active rates byte-identical; concurrent activation serializes; admin/coder/practice role refusal; stale/multi-locality mapping blocked; undo restores prior quarter/mapping; no outbound PHI.