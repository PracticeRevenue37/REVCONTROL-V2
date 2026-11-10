# Pre-publish acceptance, pending SQL and LEIE reload

## Preflight result: do not publish yet

Publishing is explicitly authorized only if everything passes. Current checks do not meet that condition:

- Application tests: **783 Vitest passed / 4 skipped**, **6 Bun passed**, **6 Python passed**.
- Full lint: **46 errors / 52 warnings**. Continue safe checks, but do not treat the release as passing.
- Guarded database golden tests: **5 skipped**. Docker and a disposable database are unavailable; RLS, migrations, fixed-date engine and staging acceptance cannot run locally. Never substitute the live database for these tests.
- Fresh database security scan completed. Previously ignored findings remain untouched. Full code/dependency scan results are stale; no clean-security claim.
- `uploads.accept_real` is OFF. **Not every existing feature flag is OFF:** AI connection test, feedback, Free report trimming, release notes and report history are enabled at100%; Summit demo is enabled with0%rollout. No switches were changed. Keeping all switches OFF and testing a flag-gated AI connection require a decision about these existing enabled capabilities; do not silently turn them off.

## What publishing would include

The code comparison uses the recorded November6 checkpoint `0adcd94`, not a verified live release identifier. It spans763files, including formatting/docs/generated records; it is not763newfeatures. Establish the actual published release before claiming an exact inventory.

| Area | Candidate changes and readiness |
|---|---|
| Public pages and layout | Page-specific server metadata, public rendering/consent safeguards, report wording, dashboard title layout and owned-source formatting. Existing screens, not newly gated features. |
| Uploads and data safety | X12 precedence/outcomes, archive/replace refusal where SQL unavailable, LEIE-reference rejection before mapping, retention/deletion safety holds. Selected-file execution is **not implemented**. |
| AI and coder QA | Active-prompt model lookup, strict output/repair, dated model notices, inactive model selection paused pending server guard, connection status, run-attributed narrative events and synthetic fixtures. No prompt activation. Connection test has an existing ONflag. |
| Admin and authentication | Single fresh-authenticator retention flow, safe verification HTTP diagnostics, terminal LEIE dashboard rates, settings/unavailable states, security hardening and hash-only failed-sign-in view. New sign-in flag is missing/OFF; its SQL is unapplied. |
| Recovery, contracts and appeals | Estimate labels, preserved appeal actions/layout, Quick Wins/Link remit/Win-rate scaffolding, evidence safeguards and tests. Quick Wins OFF; Autopilot/suggestions/archival/canonical flags missing/OFF. Canonical ledger/reset is **not ready**. |
| Product, groups and feeds | Status/health failure handling, flags/history/feedback, group/partner summary-only guards, connector isolation and SFTP bridge source. Billing/status OFF; provider/hosting/staging acceptance incomplete. Existing history/feedback are ON. |
| Engineering | CI gates, golden61coverage, isolation negative controls, security/dependency/formatting tooling and launch drafts. Proposed docsSQL do not deploy automatically. |

## Golden comparison: do not claim date-only differences

Stored run8af1b3f4 is still held, QA pending, never published by this task.

Its Blue Cross payer slice is **130lines / $861.02**, matching the authoritative golden fixture. But whole-practice underpayments are **755lines / $4,896.72**. The current comparator reads whole-practice totals against the payer-specific fixture; that scope error must be corrected and negatively tested without changing golden_expected.json or audit math.

Its headline underpayment bucket is **$5,106.58 annualized**, while the recorded November4/6 report bucket was **$4,896.72**. That is a non-denial difference requiring explanation from period/annualization metadata. Bundling headline is$4,491.54 (not an exact$4,491.55 target). Recoverable denials are$2,008.22 and are date-sensitive. Available denial counts, E/M distribution, modifier25, A/R and BlueCrosspayer slice match their read figures, but all61checks have **not** been independently verified. Do not certify “no other difference.”

## Implementation after approval

1. Produce an exact release inventory and per-feature gate matrix, distinguish bug fixes from new features, and verify each used table/function against applied schema. Resolve missingflag catalog entries and incomplete server guards without enabling anything.
2. Correct payer-specific golden observations/comparison; independently compare every available stored run figure and all headline buckets, retaining explicit unavailable checks. Add concrete scope regression tests. Do not execute engines or mutate report totals.
3. Resolve approved lint failures in bounded equivalent-code batches; run safe full suites, native parsers and Python tests. Require disposable CI/staging/golden evidence for checks unavailable locally.
4. Recheck current security/dependency results. Publish only after every required gate passes; otherwise report blockers. Publication must not call report publish/release or regenerate the held report.
5. If publication succeeds, check public health/login and genuinely authenticated admin/Summit report plus one fresh-code AI test. Do not count login redirects or mock sessions as authenticated acceptance. No session/credential bypass.

## Database sets — waiting for fresh backup and full SQL review

The user is taking a new backup; confirmation has **not** arrived. Daily database snapshots exclude storage. No SQL/data changes before confirmed backup timestamp and complete SQL/rollback review plus SQLgo.

1. **Summit reset+canonical upsert:** current prepared reset archives latest817+4 separately and preserves original817+3. Canonical claim/aggregate identity, payment history and republish-adds-zero acceptance are still incomplete. Finish as one reviewed coherent package; never apply reset alone while future publish can reinsert duplicates. Test rollback before live execution.
2. **Exclusion identity:** conservative practice/person+DOB/NPI and stableSAM/LEIE record keys, originalreview attribution, conflict/ambiguity refusal, no manual clearance. Existing run checks need an explicit audited reconciliation of the prior decision, not only a BEFORE INSERT trigger. Rechecking must not release/publish the held report automatically. CompleteSQL and exactrollback remain required.
3. **Hash-only failed-sign-ins:** additive admin/session/MFA guarded read routine with audited views and missingflagOFF. Rollback revokesexecution. Extend rolematrix before applying; no rawidentity recovery or logging.

## LEIE investigation and reload

November5 history retains only `LEIE_RELOAD_FAILED`,497ms,0processed, no source total. It cannot distinguish URL, format, network or size retrospectively.

Current official URL: `https://oig.hhs.gov/exclusions/downloadables/UPDATED.csv`. Both curl and Python requests fail certificate validation in this sandbox before receiving an HTTPresponse. **Do not disable TLS verification**, and do not infer that this was the historical hosted failure.

Current Main already records download/body/parse/stage/progress failure stages and keeps activation atomic. Confirm hosted network behavior and deployed source after release alignment; add bounded format/size diagnostics only where needed. One actual test reload must use the existing admin fresh-code/queue path after fixes pass, preserving November3active80583list on failure. Do not run an untested legacy reload as a substitute while publication is blocked.

## Report and limits

No publication requested, no migration/datawrite/reload, no switch change, no held-report release. Changed so far: roadmap and this plan only. SQL application waits freshbackup/fullSQLgo; exactdeployedinventory/authentic smoke/disposable acceptance remain unverified. A deep code-security scan can be run before a later release; current preflight database scan is not a whole-app certification.