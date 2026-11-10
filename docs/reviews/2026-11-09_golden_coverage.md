# Golden coverage reconciliation — 9 November 2026

## Correction of the counts

- The current preview comparator is **not the old 30-check version**: it already compares all **45 current numeric outcome fields**, plus period start/end, A/R as-of date and a headline/bucket invariant: **49 checks**.
- The historical implementation recovered from Git has 30 checks: 28 numeric comparisons (27 distinct fixture figures; the benchmark is tested once per provider) plus two invariants. The review’s 34/34 is not supported by this recovered comparator. No retained four-item manifest proves which four the review counted; assigning four names would invent evidence.
- Comparing the recovered old implementation with the fixture finds **18 omitted numeric outcome fields, not four**. All 18 are now mapped. Old omissions came from a hand-written comparator limited to selected report fields; provider counts and hygiene metrics now use additional database/engine observations.
- An actual engine run is NOT certified: disposable Docker and a verified PostgreSQL clock of 2026-09-15 are still required. Unit fixtures are not database acceptance.

## Every current numeric outcome

| Fixture path                                           |       Expected | Old 30-check comparator | Current comparator                  |
| ------------------------------------------------------ | -------------: | ----------------------- | ----------------------------------- |
| `totals.claims`                                        |       1,429.00 | Compared                | Compared; missing observation fails |
| `totals.claim_lines`                                   |       1,913.00 | Compared                | Compared; missing observation fails |
| `totals.lines_per_provider.Dr Alice Smith`             |         953.00 | OMITTED                 | Compared; missing observation fails |
| `totals.lines_per_provider.Dr Bob Lee`                 |         960.00 | OMITTED                 | Compared; missing observation fails |
| `denials.Medicare.lines`                               |       1,061.00 | Compared                | Compared; missing observation fails |
| `denials.Medicare.denied_lines`                        |          81.00 | Compared                | Compared; missing observation fails |
| `denials.Medicare.denial_rate_lines_pct`               |           7.63 | Compared                | Compared; missing observation fails |
| `denials.Medicare.billed_usd`                          | 280,980.00 USD | Compared                | Compared; missing observation fails |
| `denials.Medicare.denied_usd`                          |  20,117.50 USD | Compared                | Compared; missing observation fails |
| `denials.Medicare.denial_rate_dollars_pct`             |           7.16 | Compared                | Compared; missing observation fails |
| `denials.Blue Cross.lines`                             |         852.00 | Compared                | Compared; missing observation fails |
| `denials.Blue Cross.denied_lines`                      |         117.00 | Compared                | Compared; missing observation fails |
| `denials.Blue Cross.denial_rate_lines_pct`             |          13.73 | Compared                | Compared; missing observation fails |
| `denials.Blue Cross.billed_usd`                        | 225,675.00 USD | Compared                | Compared; missing observation fails |
| `denials.Blue Cross.denied_usd`                        |  30,410.00 USD | Compared                | Compared; missing observation fails |
| `denials.Blue Cross.denial_rate_dollars_pct`           |          13.48 | Compared                | Compared; missing observation fails |
| `denials.by_category_lines.eligibility`                |          54.00 | OMITTED                 | Compared; missing observation fails |
| `denials.by_category_lines.prior_auth`                 |          35.00 | OMITTED                 | Compared; missing observation fails |
| `denials.by_category_lines.bundling`                   |          61.00 | OMITTED                 | Compared; missing observation fails |
| `denials.by_category_lines.medical_necessity`          |          21.00 | OMITTED                 | Compared; missing observation fails |
| `denials.by_category_lines.missing_info`               |          19.00 | OMITTED                 | Compared; missing observation fails |
| `denials.by_category_lines.timely_filing`              |           2.00 | OMITTED                 | Compared; missing observation fails |
| `denials.by_category_lines.duplicate`                  |           6.00 | OMITTED                 | Compared; missing observation fails |
| `em_distribution.Dr Alice Smith.established_em_lines`  |         552.00 | Compared                | Compared; missing observation fails |
| `em_distribution.Dr Alice Smith.share_99214_99215_pct` |          71.01 | Compared                | Compared; missing observation fails |
| `em_distribution.Dr Bob Lee.established_em_lines`      |         539.00 | Compared                | Compared; missing observation fails |
| `em_distribution.Dr Bob Lee.share_99214_99215_pct`     |          13.54 | Compared                | Compared; missing observation fails |
| `em_distribution.benchmark_99214_99215_pct`            |          24.84 | Compared                | Compared; missing observation fails |
| `modifier25_rate.Dr Alice Smith`                       |          96.62 | Compared                | Compared; missing observation fails |
| `modifier25_rate.Dr Bob Lee`                           |          61.86 | Compared                | Compared; missing observation fails |
| `ar.total_ar_usd`                                      |  66,000.00 USD | Compared                | Compared; missing observation fails |
| `ar.days_in_ar`                                        |          45.70 | Compared                | Compared; missing observation fails |
| `ar.ar_over_90_pct`                                    |          21.21 | Compared                | Compared; missing observation fails |
| `ar.ar_over_120_usd`                                   |   9,000.00 USD | OMITTED                 | Compared; missing observation fails |
| `ar.net_collection_rate_pct`                           |          78.94 | Compared                | Compared; missing observation fails |
| `hygiene.duplicate_lines`                              |           6.00 | OMITTED                 | Compared; missing observation fails |
| `hygiene.missing_dx_lines`                             |          10.00 | OMITTED                 | Compared; missing observation fails |
| `hygiene.unspecified_dx_share_pct.Dr Alice Smith`      |          18.15 | OMITTED                 | Compared; missing observation fails |
| `hygiene.unspecified_dx_share_pct.Dr Bob Lee`          |          37.89 | OMITTED                 | Compared; missing observation fails |
| `hygiene.median_charge_lag_days.Dr Alice Smith`        |           2.00 | OMITTED                 | Compared; missing observation fails |
| `hygiene.median_charge_lag_days.Dr Bob Lee`            |           8.00 | OMITTED                 | Compared; missing observation fails |
| `hygiene.derm_two_primary_biopsies_claims`             |           8.00 | OMITTED                 | Compared; missing observation fails |
| `hygiene.derm_17004_with_17000_claims`                 |           5.00 | OMITTED                 | Compared; missing observation fails |
| `underpayment.underpaid_lines`                         |         130.00 | Compared                | Compared; missing observation fails |
| `underpayment.variance_usd`                            |     861.02 USD | Compared                | Compared; missing observation fails |

## Every other figure/date in the file

| Field                                         | Value                                                                                            | Treatment / limitation                                                                                                                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `as_of`                                       | 2026-09-15                                                                                       | Compared against report A/R snapshot; runner also verifies actual isolated database date before writes. Clock provisioning remains blocked.                                                                              |
| `period[0]`, `period[1]`                      | 2025-10-01 / 2026-09-15                                                                          | Both compared to report metadata.                                                                                                                                                                                        |
| `underpayment.cpts`                           | 99214, 11102                                                                                     | Numeric-looking code identifiers, not dollar/count outcomes. Current comparator does not assert line-level code membership; requires retained per-line underpayment observation data and an approved test-only addition. |
| `underpayment.from_dos`                       | 2026-03-01                                                                                       | Scenario scope, not compared directly. Current aggregate payload cannot prove all selected lines satisfy this date. Requires per-line observations, not copying the fixture into actual values.                          |
| `underpayment.payer`                          | Blue Cross                                                                                       | Scenario scope. Aggregate lines/dollars are compared, but this field is not independently checked as scope. Requires observed payer/source-line data.                                                                    |
| `planted_claim_ids.derm_two_primary_biopsies` | CLM501401–CLM501408                                                                              | Synthetic identifier range, not numeric total. Count 8 compared; exact finding membership not checked by current comparator.                                                                                             |
| `planted_claim_ids.derm_17004_with_17000`     | CLM501409–CLM501413                                                                              | Count 5 compared; exact membership needs line/finding observations.                                                                                                                                                      |
| `planted_claim_ids.missing_dx`                | CLM501414–CLM501423                                                                              | Count 10 compared; exact membership not checked.                                                                                                                                                                         |
| `planted_claim_ids.duplicates`                | CLM501424–CLM501429                                                                              | Count 6 compared; exact membership not checked.                                                                                                                                                                          |
| `em_distribution.benchmark_source`            | CMS 2024, dermatology established 99214 + 99215                                                  | Descriptive provenance with numeric-looking year/codes; benchmark 24.84 is compared. Source text is not asserted by numeric comparator.                                                                                  |
| `hygiene.unspecified_dx_definition`           | B07.9, L30.9, L98.9; official description contains unspecified; denominator lines with diagnosis | Definition/code metadata, not scalar figures. Provider percentages compared; not a separate engine-definition assertion.                                                                                                 |
| `exclusion_planted`                           | Carol Zztest; possible match, name only; NOT APPLICABLE on live official lists                   | Do not count fictional official-list matching as a pass. Isolated seeded-list acceptance required for a positive fixture check.                                                                                          |

### Historical numbers: preserved, not asserted as current outcomes

The entire JSON contains **51 numeric leaves**: 45 current outcomes and six numeric leaves in `change_notes`. The latter describe approved old/new values and are not six extra engine outcomes. Comparing old values against today’s engine would require contradictory expectations. Current `to` values are already compared at their live fixture paths.

| Historical path                       | Value | Current-outcome handling                                    |
| ------------------------------------- | ----: | ----------------------------------------------------------- |
| `change_notes[0].from.Dr Alice Smith` |   0.0 | Superseded historical value; not a current outcome          |
| `change_notes[0].from.Dr Bob Lee`     | 21.04 | Superseded historical value; not a current outcome          |
| `change_notes[0].to.Dr Alice Smith`   | 18.15 | Compared at hygiene.unspecified_dx_share_pct.Dr Alice Smith |
| `change_notes[0].to.Dr Bob Lee`       | 37.89 | Compared at hygiene.unspecified_dx_share_pct.Dr Bob Lee     |
| `change_notes[1].from`                |  40.0 | Superseded historical value; not a current outcome          |
| `change_notes[1].to`                  | 24.84 | Compared at em_distribution.benchmark_99214_99215_pct       |

- All three change-note dates are 2026-11-04: approval history, not service dates or current results.
- Headline $22,403.40 / $22,357.90 and the review’s 34 are **not outcome fields in this JSON**. They cannot be certified by the JSON comparator without an independently approved expectation and matching run/date.
- The old recoverable-denials bounds invariant is not present in the current 49 checks; this is a removed ancillary safeguard, not a missing fixture figure. Restore it in the next approved comparator-only change rather than silently claiming it still runs.

## Verification

- `tests/ci-golden-compare.test.ts`: 51 passed, including 45 changed-expected-value rejection tests.
- `tests/golden_single_source.test.ts`: 3 passed. `tests/financial-preservation.test.ts`: 4 passed. **58 focused tests passed, zero failed.**
- No source/fixture/SQL changes in this reconciliation. Full suite not rerun; last recorded full safe result 726 passed / 4 skipped. Latest lint remains failing (8,774 formatting + 143 other errors; 54 warnings).

## Proposed next comparator-only work (requires go)

- Add independent observed source-line scope/membership checks for payer, CPTs, from-DOS and planted claim ranges; missing data must fail. Preserve current 45 numeric comparisons and historical-note exclusions.
- Restore recoverable-denials bounds; add mutation tests for each new rule. Touch tools/golden-compare.ts, tools/ci_golden_engine.ts and existing comparator tests only. No tables, engine/RLS changes, migrations, switches or publishing.
- First identify available output/source observations; if scoped evidence cannot be obtained without locked engine changes, report the specific block instead of manufacturing actual values.
