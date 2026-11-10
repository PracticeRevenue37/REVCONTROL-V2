# Pre-submission claim scrubber — complete existing safeguards

## Reuse, not rebuild

The existing Claims worklist already accepts isolated 837P/CSV drafts, stores evaluations/factors, sorts by risk, supports versioned corrections and masked exports, and shows **Estimated denials prevented**. Reuse these screens and tables; no second scrubber or redesign.

The historical audit engines are run-based and write findings. Calling them against drafts would violate the locked-engine rules. Continue using the existing isolated `scrub_evaluate` with shared supported reference rules; do not describe unsupported checks as fully evaluated.

## Build only missing protections

1. Route intake, connector processing and repeated checks/corrections through bounded queued work, reusing the existing upload/worker queue wherever possible. Current scrubber intake evaluates a whole batch inline; inspect and close sibling bypasses. Keep BAA, file validation, upload limits, tenant checks and pre-submission purpose isolation.
2. Update only scrubber-owned reference evaluation where needed: select ICD-10 release by service date using the existing release catalogue, validate supported NCCI/MUE/modifier/hygiene/specialty predicates, and keep jurisdiction-specific LCD and dated payer enrollment **Not evaluated** without supporting evidence. Do not invent policy coverage or silently mark low-score claims Ready.
3. Preserve transparent scoring and immutable factor snapshots, exact same-practice payer × CPT × normalized-modifier 835 history, authorization evidence and documented filing limits. Verify original evidence and source eligibility, history deduplication and date boundaries; missing evidence contributes no fabricated risk.
4. Ensure reevaluation reflects current filing age and current valid references without overwriting previous evaluations. Preserve optimistic revision checks, idempotency and submitted-claim protection.
5. Preserve the existing risk-sorted worklist, top three reasons, line fixes and formula-safe masked correction export. Weekly prevention remains an **estimate**, counts only uniquely corrected and marked-submitted eligible claims, and never claims proven payer avoidance or recovered money.
6. Gate new behavior with an Admin product switch **default OFF** and existing Essentials/Complete scrubber limits; Free uses the existing Unlock screen. No existing switch activation, billing work or new AI/model training.

## Proposed scoring — keep existing values

Plan approval confirms these existing weights rather than introducing new ones:

- Definite supported rule hit: **25 points**; conditional review: **10 points**; distinct rule contribution capped at **60**.
- Own-practice 835 denial rate × **25**, with **at least 20** matching adjudicated lines within 12 months; highest line contribution once per claim.
- Missing documented required authorization: **25**, once per claim.
- Filing age at **75% / 90% / beyond 100%** of documented limit: **10 / 20 / 30**; exactly at deadline stays 20.
- Total capped at **100**, a priority index, not a probability. Top three positive reasons have deterministic ties; clean claims need no invented reasons.

## Tables, pages and approval gates

- Reuse `scrub_batches`, `scrub_claims`, `scrub_lines`, `scrub_evaluations`, `scrub_events`, `scrub_payer_policies`, files and existing worker state. Prefer no new tables; durable queue/evaluation state may require additive columns or narrowly scoped functions.
- Pages: existing practice/admin Claims worklist and Connections purpose selection only where a queued state/remedy is necessary. Preserve all existing colors/fonts/spacing/layouts; no theme/global CSS/shared-component changes.
- Expected code: scrubber service, isolated claim input/types, existing parse/connector/worker dispatch, product switches and tests. Backend rules apply to all affected files.
- Before any database change: request a fresh backup, show **complete proposed SQL and touched tables/functions/grants**, and wait for separate **go**. Do not change existing RLS or audit-engine SQL/math, all 13 checks, published reports or Summit golden 130 lines / $861.02. Any new table needs explicit grants, deny-by-default tenant/role access and isolation-matrix coverage.

## Tests and exact acceptance

- Save synthetic expected answers before implementation, using the unchanged synthetic generator in a separate disposable TEST practice.
- Planted MUE + missing diagnosis + required authorization: **75**, with those three reasons; corrected supported equivalent: **0**. A zero score with missing enrollment/LCD/reference evidence stays **Incomplete**, not Ready.
- History: **10 denied of 20 = 50% → 12.5 points**; 19 matching lines, foreign-practice data or mismatched modifiers cannot supply that history.
- Filing: age **74/75/90/100/101** with a 100-day policy → **0/10/20/20/30**. Combined rules/history/auth/filing never exceed 100.
- Test supported rule families, unavailable references, effective dates, per-line fixes, exact three reasons, factor preservation, queued retries/concurrency, correction revision safety, duplicate submission and weekly estimate eligibility.
- Test authenticated tenant/role isolation, BAA/plan/size gates, upload and connector purpose boundaries, exported masking/formula safety and immutable evaluation evidence. Golden audit outputs remain unchanged.
- Run full local suites, disposable SQL/golden/isolation and synthetic signed-in staging flows. Check existing screens at 390/1024/1440 in all themes without appearance changes.

## Stop conditions and evidence

Disposable CI/staging is currently unavailable. Local fixture/unit work can proceed after plan approval, but database and authentic end-to-end acceptance cannot be claimed without the isolated target. Never substitute shared Summit/live tests or weaken missing-reference checks to get green.

Report exact pass/fail/skips, changed files/migrations, unavailable coverage and remaining decisions. No publish or switch activation.
