# Current BAA display correction

## Repository changes
- Onboarding step 4, standalone BAA and Settings share the current-version display, now titled “Signed version 2026-11-10” with actual signing date and signer. Status additionally uses the existing `has_signed_baa()` read.
- Acceptance data refreshes when the page regains focus or becomes visible. Previous versions appear only in a separate history disclosure; the current panel never renders their draft text.
- Staff practice detail separates current acceptance from history. Admin downloads read the current agreement through existing authenticated permissions and pass its explicit ID to the unchanged protected downloader.
- Approved canonical text, its pinned SHA-256, PDF generation, existing PDF bytes, email code and SQL are unchanged.

## Read-only evidence
Real uploads were OFF. Summit's current agreement is `1f3815c9-4432-4b20-a920-8bf6d2088285`, signed November 12, 2026 at 12:01:19.959147 UTC. Its 2026-09 acceptance is historical. Current acceptance has linked details and a stored PDF path, but its PDF hash remains NULL.

The reported old-version wizard was not reproduced from current source: it already selected the November version before this task. This change strengthens current/history presentation and refresh behavior; it does not establish whether the user's earlier preview had stale application code.

## Validation
- Full Vitest suite: 985 passed, 14 skipped, zero failures.
- Remaining Bun suites: 6 passed, 5 skipped, zero failures. Combined: 991 passed, 19 skipped.
- Changed-file lint: zero errors, one existing redirect-effect dependency warning.
- Preview compilation: build OK.
- Six synthetic browser runs at 390/1024/1440px across practice owner and admin. Wizard, standalone page, Settings and staff detail showed current version/history separation without horizontal overflow or page exceptions. Legacy-only wizard required signing; focus refresh picked up a newly returned current acceptance.
- Synthetic protected download completed the authenticator dialog and submitted the explicit current ID; the response was deliberately refused to model unavailable evidence. No genuine agreement downloads, acceptances, stores or other writes occurred.
- Canonical integrity, Unicode/PDF fidelity, immutable stored-PDF checks remained passing in the full suite.

## Inventory and boundaries
| Surface | Outcome |
|---|---|
| Wizard, BAA page, Settings | Shared corrected current/status/text/history view |
| Staff practice detail | Current/history separated; explicit current-ID download |
| Dashboard and onboarding completion | Existing `onboarding_status` uses current `has_signed_baa`; unchanged |
| Upload warning | Existing `has_signed_baa` check; unchanged |
| Admin lead stages and CRM signing dates | Historical lifecycle/activity, not proof of current consent; unchanged |
| Admin signed-BAA aggregates | Existing SQL counts any historical acceptance; SQL change outside scope |
| Connector/scrubber any-agreement checks | Legacy SQL remains; unconditional current-BAA file trigger remains unchanged |
| Email and PDF renderers | Already agreement-specific; unchanged |

No SQL to run, no secrets needed, no database changes, publication, emails, audits, feature flag changes or report releases.

## Open risks
- Summit's missing recorded PDF hash still blocks the verified stored-PDF download. A separately approved repair is needed; this task does not regenerate evidence or bypass verification.
- Genuine hosted role/session/download acceptance and the 19 skipped DB/golden tests are unverified. Synthetic browser interception is not a security-policy acceptance test. Read-only installed policies confirm authenticated admins have agreement-read access through existing `is_member`/internal assurance checks.
- Historical admin aggregates and legacy SQL checks remain as documented, not silently rewritten.