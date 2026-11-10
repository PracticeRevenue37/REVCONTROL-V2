# Pre-submission claim scrubber

## Outcome

Add a claim worklist for unsubmitted 837P and CSV claims, sorted by a transparent 0–100 risk index. Each claim shows its top three reasons, line-level suggested fixes, check coverage, and correction status. Version 1 uses no AI. Audit calculations, audit engine SQL, published reports and Recovery remain unchanged.

## Important implementation decision

The current audit engines accept audit-run IDs, read organization-wide historical tables, write audit findings, and often return grouped rather than line-specific findings. They cannot safely be invoked as a draft-claim mode in the current database without modifying their SQL or audit inputs.

Build a **separate pre-submission rule evaluator using the same reference tables, settings and applicable rule predicates**. Do not claim it is the unchanged audit engines running in a new mode. Test predicate parity for supported checks, explicitly list unsupported aggregate/retrospective checks, and mark missing references or evidence “Not evaluated,” never “Clear.”

Approval of this plan approves that adjustment to item 2. Literal execution of the unchanged engines would instead require a separate isolated engine database, which is not currently configured and would still not guarantee line attribution.

## Intake and rule checks

- Add an explicit pre-submission intake purpose. Existing audit uploads keep their current behavior.
- Reuse private storage, quarantine, content/size checks, BAA and uploads-open/Test-practice gates. Store drafts separately; never insert them into historical claim or audit tables.
- Accept professional 837P and mapped CSV. Preserve authorization evidence, service dates, modifier sets, units and a stable hashed patient linkage. Do not retain raw PHI in factors.
- Add purpose-aware dispatch to the existing connector intake, without presenting unavailable SFTP/EHR/partner feeds as working. Connector CSV requires an explicit validated format path; existing audit connector restrictions stay intact.
- Check applicable NCCI pairs, patient/day MUE, modifiers/global-period context, ICD-10/LCD, hygiene, specialty and cached enrollment evidence. Population-rate screens are practice warnings, not invented claim-line failures. A suggested modifier is conditional on documentation, not an automatic coding correction.
- Retain rule/reference versions and unavailable-check reasons. Authorization requirements need a documented payer/CPT policy with effective dates; absence of a policy means unknown, not “authorization not required.” Filing limits come from documented payer policy; no invented 90-day assumption.

## Proposed transparent scoring defaults

Scores are a prioritization index, **not a probability of denial**. Calculate in SQL and version the policy. Add contributions and cap the result at 100; count a rule instance once, not once per duplicated finding.

| Factor                                                                  | Contribution                                                                                        |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Definite rule failure                                                   | 25 per distinct hit, combined rule contribution capped at 60                                        |
| Conditional/documentation-dependent rule warning                        | 10 per distinct hit, within the same 60-point cap                                                   |
| Own-practice payer × CPT × exact normalized modifier-set denial history | Observed rate × 25; minimum 20 adjudicated historical lines in the preceding 12 months              |
| Documented authorization requirement, no authorization number           | 25, counted once per claim and not again as a rule hit                                              |
| Filing age versus documented limit                                      | 0 below 75% of limit; 10 from 75% to below 90%; 20 from 90% through the deadline; 30 after deadline |

For multi-line claims, use the highest eligible line-level historical rate as the claim history factor; retain every line's sample size and rate. No matching/minimum history contributes zero **with “Insufficient history” shown**, rather than asserting no historical risk. Missing required checks prevents a “Ready” state even if the numeric score is low. Top reasons are the three largest contributions, with deterministic tie ordering.

Historical outcomes must be backed by the practice's own 835 evidence. Repeated remittances must not multiply the denominator. Existing 835 parsing discards remitted modifiers: only use unambiguous remittance-to-billed-line matches; ambiguous history stays unavailable. Add modifier evidence preservation for future 835s without changing existing payment calculations or matching behavior.

## Worklist, corrections and weekly metric

- Add a portal Claim scrubber page with risk ordering, payer/status filters, line fixes, factor breakdown and evaluation coverage.
- Use cards on small screens and a table where it fits; verify 390, 1024 and 1440px and keyboard/contrast accessibility.
- Version corrections, recheck server-side, then track ready/submitted states with append-only events. Original and revised evidence remain attributable; no automatic submission to payers.
- Export suggested corrections as formula-safe CSV with masked claim references and an audited download. No patient names, account numbers, raw EDI or PHI in export/logs/analytics/AI.
- Weekly **“Estimated denials prevented”** is the sum of baseline matched historical denial probabilities for uniquely counted claims corrected, successfully rechecked and marked submitted during that practice's week. Require at least 20 matching historical adjudicated lines; exclude missing-history and unresolved/unevaluated claims. Count each claim once and retain supporting factors. Show eligible fixed/submitted claim count beside the estimate. It is not proven recovery, not a guaranteed counterfactual and never a dollar metric.

## Security and implementation

- Add separate draft/batch, line, evaluation, factor and event storage with explicit grants and role policies: practice owners/members their own practice; coders only assigned practices; admin authorized access; sales no claim-level access.
- Writes, correction transitions, evaluation and exports require the existing verified-session and tenant guards. Use existing MFA/step-up requirements for sensitive downloads.
- Server-only parsing and SQL scoring; private retained uploads follow existing encryption, retention and disclosure auditing.
- Apply each schema change once as complete SQL and mirror it in the next numbered `supabase-source/migrations` file. Provide the exact migration SQL and every applied live migration in the completion report.
- Keep routes as wrappers and use existing worklist/navigation/design components. Document isolation and evaluator rules in the relevant AGENTS guidance.

## Verification and completion report

- Unit tests for every scoring factor, cap, exact matching, minimum sample, top-three ordering, deduplication, missing coverage and weekly eligibility.
- Synthetic 837P/CSV with planted NCCI/MUE/diagnosis/modifier/auth/filing errors scores high for the expected reasons; clean fully evaluated claims score low. Test reference-unavailable states separately.
- Database role/tenant checks, audit-table immutability, idempotency and masked exports; no engine definition changes. Use only Summit TEST synthetic records for permitted live checks, then delete test artifacts and disclose unavoidable immutable audit events.
- Browser intake → results → correction → recheck → export with synthetic data at the three required sizes. Any unavailable authentic session or reference evidence is a named blocker, not a claimed pass.
- Report changed items/files, exact SQL/live migrations, required secrets, tests/results and remaining limitations. Do not publish without an explicit request.
