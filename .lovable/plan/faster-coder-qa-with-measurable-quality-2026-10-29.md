# Faster coder QA with measurable quality

## Scope

Extend the existing Tier 2 QA queue, encounter review and Prompt versions pages. Keep audit engine SQL, dollar calculations, second-coder sign-off and normal publication rules unchanged. Do not publish.

## Coder review

- Highlight only the selected finding’s verified evidence spans. Offsets must be in range and the exact quoted text must equal the note substring; discard mismatches. Recheck against the note actually displayed because the AI reviews deidentified text and the coder currently reads the original note.
- Show model-reported confidence separately from measured regression accuracy. Existing reviews without verified spans show evidence unavailable, not invented highlights.
- Support A accept, E edit, R reject and N complete/next encounter. Preserve finding navigation, ignore shortcuts while typing, and make edit/reject dialogs fully keyboard accessible. Reject requires a nonblank reason, enforced by the server.
- Prevent duplicate decisions and navigation while saves are pending; move selection to the next undecided finding. Preserve required second review and show publication failures rather than silently swallowing them.
- Record active review time per encounter/coder, excluding background-tab time. Persist through authenticated review sessions, including completion and resumed encounters; label it as active review time, not total turnaround.

## Queue and learning

- Sort the existing coder queue by the three-business-day deadline, calculated from chart readiness. Show Due, Overdue and waiting-for-second-review states. Business days exclude weekends; holidays are not inferred.
- Add personal completed-encounter throughput, active review time and agreement with denominators and an explicit reporting period.
- Snapshot the source AI review, prompt version and finding type on every coder decision, including first and second decisions and coder-added findings without an AI source.
- Show first-review agreement and rejection-reason categories by prompt version and finding type. Keep free-text rejection reasons restricted to authorized reviewers; aggregate dashboards use controlled reason categories, not potentially sensitive text.

## Regression and promotion

- Use the existing fixed fictional regression set and scorer. Require both E/M accuracy ≥90% and procedure accuracy ≥95%, with nonzero samples and no failed cases. Penalize extra procedure predictions rather than accepting recall alone.
- Persist evaluation identity, fixture hash, prompt body/model fingerprint, counts, scores, status and timestamps. Only the trusted regression runner may write results; admins cannot type in a passing score.
- Enforce promotion in the database, including both “Make active” and create-and-activate paths and direct writes. A failed, incomplete, missing or stale evaluation cannot promote a chart-review prompt. Narrative prompts retain their current behavior.
- Keep observational coder agreement separate from regression certification; the former does not authorize promotion.

## Chart privacy boundary and blocker

The user confirmed the signed BAA covers the direct Anthropic account only, not Lovable’s AI gateway. No real chart text will be sent through the gateway.

The existing direct chart-review call remains unchanged; this work will not add or expand direct Anthropic calls. New live AI evidence generation and an in-app chart regression runner remain blocked until a supported processing path is covered by the required agreements. The review UI, exact-span validation, decision history, timing and fail-closed promotion gate can be built and verified without sending chart text to AI. Missing approved evaluations leave new prompts inactive.

## Technical implementation

- Reuse `QaReview.tsx`, `QaQueue.tsx`, `Prompts.tsx`, existing QA RPCs and authorization guards.
- Add small shared span, timing and quality-policy helpers with tests. Store offsets and verification metadata rather than duplicate chart text in new learning tables.
- Apply one complete numbered migration for QA metadata, review sessions and regression certification with explicit grants/RLS. Preserve practice-owner/member/sales denial of coder-only data; assigned coders and admins retain appropriate access. Mirror exact applied SQL in `supabase-source/migrations/` and document all live changes.
- Verify authorized note access is audit-logged before any note response. No PHI, notes or free-text reasons in logs, emails, analytics or regression summaries; no new browser secrets.

## Acceptance checks and report

- Unit tests: valid/mismatched/out-of-range spans, Unicode offsets, overlapping highlights, required rejection reason, active time, business-day deadlines and exact 90%/95% boundaries.
- Database tests: role/tenant boundaries, immutable prompt attribution, second-review preservation and all promotion bypass paths. Run only in an isolated disposable database; unavailable credentials are reported as blocked.
- Synthetic browser journey: finish an encounter with keyboard only, verify note highlights, edit/reject reason validation, save readback and queue navigation at 390/1024/1440. If real managed sessions fail, label synthetic interception explicitly, never as authentic verification.
- End with changed files, exact migration SQL locations, secrets, passed/blocked tests and remaining risks. No production-data tests or publishing.
