# Financial preservation, Summit restore, 90-day retention and public SEO

## Approval boundaries

Approve this plan with **go** to prepare complete SQL/rollback and implement only the non-database code/tests. Apply no database change or cleanup until the final SQL, backup evidence and disposable acceptance are reviewed and you reply **SQL go**. No switches, audit starts, AI requests or publication. Engines, all 13 checks, dollar formulas, existing RLS and Summit 130 lines/$861.02 stay locked.

Detailed evidence, all cascade names, current counts and Docker checklist: `docs/FINANCIAL_SAFEGUARDS_PLAN_2026-11-09.md`.

## What was verified

- Real uploads remain OFF. Current file deletion explicitly removes denials/payments and can cascade into appeals/history; changing one foreign key alone will not fix it.
- Summit ledger: **817 rows / $46,534.75 Identified estimate**. Latest eligible report by publication time: **$22,357.90** (6 Nov); older baseline **$22,403.40** (4 Nov). No cleanup after-value guessed.
- Ninety-day count-only inventory at 9 Nov 16:10 UTC: **0 organizations due**, **0 affected rows** and **0 expired scrub drafts** under current eligibility. Nothing purged.
- Published HTML uses generic tags for 16 pages and 2 aliases; shared public rendering is disabled on the server. `/about` is 404 and no current links to it were found.
- Golden comparator currently checks **30**, not verified 34/34. Fixture has no `as_of`; its period ends **2026-09-15**, also the generator's snapshot date. Seven existing comparator/source tests passed; no database acceptance ran.

## 1. Preserve financial records on file removal

- Add archive actor/time/reason fields to `files`; hide archived uploads but keep source rows, objects and financial evidence.
- Fully replace deletion/Replace routines and change all callers so archival never triggers object deletion. Guard direct hard deletion of a file or ZIP descendants with protected financial dependencies.
- Propose denial→appeal RESTRICT and recovery/evidence protection. Inventory organization/run cascades separately; no silent unrelated lifecycle change.
- Keep finished report amounts unchanged. **Hidden files still feed locked engines**: this plan does not pretend archival excludes audit inputs.

## 2. One recovery opportunity across runs

- Canonical claim-line identity: practice + stable claim + stable line + finding type; refresh through new run observations without resetting payment/status history.
- Reuse existing events; propose append-only observations, immutable payment evidence and non-counting duplicate aliases. New tables have explicit grants, deny-by-default RLS and isolation coverage.
- Preserve every event, payment, status and original reference. Ambiguous identities/baselines/aggregate membership fail closed as Needs engineering review.
- Nonclaim A/R needs population/period identity, not a fabricated claim. Missing-modifier aggregates need genuine line membership.
- Present SELECT-only duplicate manifest and **Identified before / projected after / excluded / unresolved / latest report total**. Cleanup has a separate approval, exact assertions, queue and disposable rollback rehearsal. Never reconstruct overwritten payments from guesses or merge by title/amount.

## 3. User-led Summit restoration and complete golden coverage

- Fix both server and ZIP-member duplicate checks to ignore archived/missing files, retaining tenant/hash locks and active-source duplicate refusal. Verify source precedence and old→new identity mapping.
- You re-upload authoritative files and start the audit after acceptance; no automated Summit reset/rerun.
- Proposed explicit disposable test date: **2026-09-15**, from the fixture period end (12:00 UTC instant). Assert the actual database clock; never modify engine SQL, fixture deadlines or dollars to simulate it.
- Compare every numeric fixture result and scope metadata with an explicit coverage manifest and one mutated-value failure test per figure. Missing data fails; actual totals determine the pass denominator, not an arbitrary 34. Historical headline expectations need separate evidence because the JSON does not define them.

## 4. Ninety-day retention without financial loss

- One canonical 90-day setting across release-based retention, receipt-based drafts and settings/public copy; review non-client eligibility so a number correction does not silently widen purging.
- Replace storage-first destructive maintenance before shorter retention can run. Preserve de-identified dollars/history while explicitly expiring PHI/attachments; soft deletion must not retain raw PHI forever.
- Produce count-only dry-run including both clocks, descendants, storage, active work, protected dependencies and hold reasons. Rerun immediately before separately approved execution; never call a purging routine for dry-run.

## 5. Public-page SEO, no redesign

- Enable public server rendering after browser-import/cookie-consent safety review; reuse existing per-page heads and correct genuinely duplicated descriptions.
- Verify raw HTML titles/descriptions/OG fields for every content route, actual alias redirects and true 404s. No About page added: no broken internal About link was found. Status stays OFF.
- Preview SEO corrections reach the published URL only after your later publication.

## Technical scope and tests

- **Tables:** `files`, `appeals`, `recovery_ledger`, `recovery_events`, `engine_settings`; proposed new recovery observations/payment evidence. Denials/remits/claim lines/findings/reports are protected dependencies, not new calculation inputs.
- **Full SQL definitions:** deletion, Replace, content hash binding, recovery sync/reconciliation, retention eligibility/draft selection/purge and required guards, with exact FK/ACL changes and rollback. Keep proposal outside migration folders until separately approved; do not mix with pending QA SQL.
- **Pages/code:** UploadCenter and parser ZIP checks; Recovery reconciliation/dashboard/export consumers; practice Settings/Admin Engine Settings; retention maintenance; public layout and existing leaf heads/aliases. Preserve existing design, themes and 390/1024/1440 layout.
- **Tests:** per-rule unit regressions, full safe local suite; raw-HTML/redirect/hydration browser checks; disposable financial preservation/alias history/payment replay/partials/reversals/Replace/ZIP/retention; full role matrix; fixed-date complete golden coverage with negative controls.

## Docker and staging dependencies

- **Docker currently wired:** fresh migrations, RLS, scrubber/contract/coder/enterprise policy tests, role matrix, deliberate tenant-leak failure control, checked-in/generated audiology and real golden ingestion/engines plus changed-dollar failure control.
- **Also require isolated DB, still to wire/run:** QA LEIE/promotion/retirement SQL, financial deletion/merge/payment tests, five re-upload cases and upload/appeal/recovery/reference/security/queue suites, 20-audit killed-worker load and fixed-clock comparison.
- **No Docker required:** ordinary unit/parser/fuzz/comparator tests. Playwright needs PR-matched synthetic staging, delivered-email sink, normal MFA/Turnstile and scoped cleanup. AI additionally needs working provider/candidate/90%–95% regression; Stripe/SFTP/SSO need their own approved test setups.
- Docker and Podman are absent here. Do not substitute the shared Summit/production backend. Full suite and DB/staging acceptance have not run for this proposal; historical 675-pass/4-skip result is not fresh evidence. Lost transaction history and ambiguous aggregates remain explicit risks.
