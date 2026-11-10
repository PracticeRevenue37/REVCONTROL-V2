# Fix upload findings and isolate upload testing

## Verified current state

- Summit Dermatology Partners is marked Test; no audit is active (three previous audits are failed).
- Golden-period counts: **1,444 claims / 1,940 lines**. Across all dates: **1,445 / 1,942**.
- The 16 TS claims have 29 lines; only 15 claims / 27 lines fall in the golden period. Removing them restores the requested **1,429 / 1,913**.
- There are **17 November 2 files**: four standalone/parent files and thirteen ZIP members; one is quarantined.
- A newer `claims_837p.txt` owns all 1,429 golden claims. Deleting it through the current delete operation would delete the golden dataset. Restore retained October 30 ownership/imports before deleting that newer source.

## 1. Report detection

- Rank matching required columns first, with explicit transactional evidence distinguishing payment/denial exports from summaries.
- Incomplete or close matches require type confirmation; never silently import an incomplete transactional export as CPT frequency.
- Preserve exact synthetic header fixtures for the two reported Summit files and existing CSV/X12/ZIP regressions.
- Keep ZIP skip-list behavior unchanged.

## 2. Optional files and required data

- Unknown uploads display **Not used in the audit** and remain available for manual mapping.
- Change the database data-quality gate so `needs_mapping` by itself is a warning, not a blocker.
- Enforce required items 1–3 from available parsed claims, payments and A/R data. Preserve other quality findings and all audit dollar calculations.
- Mirror the complete approved migration in the next numbered source migration; include its exact SQL in the implementation report.

## 3. Durable ten-minute failure

- Persist processing-attempt start/identity and use the existing scheduled maintenance path to fail overdue parsing/quarantined attempts.
- Store a fixed timeout reason and display **Failed — please upload again**.
- Add a durable admin alert without patient details; email delivery is not guaranteed while the sending domain remains unverified.
- Prevent a late parser completion from replacing the failed status. Do not claim this reverses rows already imported; validate safe retry behavior separately.
- Test timeout boundary and stale completion using synthetic fixtures, without running live audit engines.

## 4. Scoped Test cleanup inventory

Delete only these November 2 files and their explicitly scoped dependent imports:

| Group        | Files                                                                                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Standalone   | Summit_TEST_ar_aging.csv; Summit_TEST_staff_roster.csv                                                                                                                                           |
| Summit ZIP   | Summit_TEST_upload_files_no_readme.zip and its 10 members: three 835s (TAET/TBCBS/TMCR), 837P claims, A/R aging, charge detail, CPT frequency, denial report, payer fee schedule, payment detail |
| UControl ZIP | UControl-Test-Data_1.zip; cpt_frequency.csv; leie_sample.csv; claims_837p.txt                                                                                                                    |

Dependent rows identified: **16 TS claims, 29 lines, 26 remits, 26 denials, 2 A/R snapshots, 51 fee-schedule rows, 2 staff rows, 69 CPT-frequency rows**. Recheck under a scoped lock before changes. Preserve prior audit records and findings; avoid deleting golden claims when removing their newer file source.

Keep and reprocess the seven October 30 files: ar_aging.csv, charge_detail.csv, denial_report.csv, payment_detail.csv, remittance_835.txt, fee_schedule_bluecross.csv, staff_roster.csv.

Use an authorized application operation with existing step-up controls; do not bypass owner/admin security. If authorized reprocessing cannot run, stop before deleting the golden source. Report before/after period counts, retained files, remaining stuck files and any blocked operations. Never start the audit.

## 5. Upload Lab TEST

- The supported path requires the owner to sign up and verify **fizarashid456+lab@gmail.com**, with practice name **Upload Lab TEST**.
- Then an authorized admin marks that practice Test using the existing audited, stepped-up control.
- Do not invent passwords, auto-confirm an account, move Summit's profile or create an inaccessible organization.
- Summit golden-only separation is now recorded in PROJECT_RECORD.md.

## Boundaries and verification

No publishing, engine-rule changes or dollar-math changes. Synthetic local tests only; no heavy engine/load testing on Tiny. Apply database fixes only after approval of this plan. Upload Lab account creation and authorized cleanup/reprocessing can remain blocked pending the owner's sign-in/verification; report them explicitly rather than claiming success.
