# Roadmap: Zero-Error Readiness for New Test Accounts

- [x] Precheck: verified `uploads.accept_real = false`, read `docs/PROJECT_RECORD.md`
- [x] Item 2: Code vs database drift audit (221 RPCs / 90 tables checked; fixed unconditional `summary_prompt_tests` read in `Prompts.tsx`)
- [x] Item 3: `upload_checklist` & QA RPCs `RPC_UNCODED` diagnosed (status 0 browser disconnect/poll; 0 HTTP 4xx/5xx in edge logs) — added hidden-tab pause/suppression, checklist transient retry, and SQL `qa_due_at(NULL)` guard
- [x] Item 4: Test-org-only synthetic NPI (check-digit valid) + Tax ID (00/99 prefix) + NPPES skip & "Not checked (test)" display
- [x] Item 5 + 8: Auto-detect payers from X12 835 (`N1*PR`, `REF*2U`, `CLP06`), 837P (`NM1*PR`, `SBR09`) & spreadsheets; auto-confirm only on exact payer ID or single alias, else "Please confirm"; Detected Payers table & removed manual Add payer entry
- [x] Item 9: "Add all detected providers" button (click-only, never automatic; unknown providers remain an audit finding)
- [x] Item 10: Your files — group mixed ZIP members by their own type (`837P`, `835`, `A/R aging`, `Denials`, etc.) instead of `Other`, and show ZIP row status from its members (e.g. `11 failed`)
- [x] Item 6: End-to-end walkthrough audit across signup/invite/MFA/login, Test org setup, onboarding/BAA, uploads (added XML guard), 16-question questionnaire, audit/held/release, report/PDF, appeals edit, support tickets, emails, and cross-org access
- [x] Tests (215/215 files, 1,563 passed / 14 skipped), build OK, Playwright 6/6 viewports (390/1024/1440 light & dark) passed
- [x] Apply consolidated SQL migration 0183 (approved and verified previously)
- [x] Apply approved 0184 with Medicare Advantage name precedence and Humana excluded from commercial names; preserve set_payer_type
- [x] Mirror 0184, add payer inference SQL regressions and owner/admin isolation probes; postcheck: uploads OFF, known types 100%, paid $102,189.95, Summit types unchanged, audit chain valid
- [x] Full offline suite: 216 files passed, 1,569 tests passed/14 skipped/0 failed; SQL fixture 21 checks passed; preview build OK; ready for Fiza to Publish with genuine browser/matrix acceptance unverified
- [x] Publish verified 0184 preview changes — scheduled by explicit approval; domain returned HTTP 200 (deployed commit parity not independently verified)

## Item 3: Test-only rejection and patient A/R reporting
- [x] Preview: 999/277CA and Rejection report ingestion, supplied spreadsheet headers, ignored Patient Name, rejection/patient-aging templates and proposed optional checklist entries
- [x] Preview and proposed SQL: rejection rate, top reasons, average resolution days and open/fixed-late rejections after 48 hours; 999 transaction counts separate, unavailable rate without denominator evidence
- [x] Preview and proposed SQL: patient aging, percentages over 90/120 days and identity-withheld top balances
- [x] Audit criteria in web/print; existing checks/math/Summit golden unchanged, no saved reports rewritten, supplemental figures appended after AI narration
- [ ] Apply revised 0185 v2 and activate Test-only master switch — explicitly NOT APPROVED; waiting for fresh backup + SQL go; real organizations remain off
- [x] Combined apply/undo SQL prepared in .lovable/reviews/item3-sql.md; no live SQL applied
- [x] Full Vitest: 217 files/1,586 passed/14 skipped/0 failed; disposable SQL 15 checks; synthetic browser 7 cases at 390/1024/1440 light/dark; build OK
- [ ] Publish Item 3 — waiting on 0185 approval/application and real signed-in acceptance; not included in earlier 0184 publication

## 1 Dec 15:23 UTC: revision and read-only review
- [x] Revised 0185 v2: private no-auth helper, cascading org FKs, FK-unlink cleanup guard, flag upsert and accepted_at timing fallback; no live SQL applied
- [x] Fresh live definitions captured; original registration/checklist bodies verified identical outside reviewed additions; uploads OFF, Az Family Health is_test true, UI uses server RPC
- [x] Eight requests reviewed without application changes; proposed 0186 needs listed separately
- [x] Existing focused tests: 76 passed/0 failed/0 skipped; preview build OK; full suite not rerun
- [ ] Implement deferred parser rules in the same approved build — waiting for approval, including supplemental-only server HMAC without changing legacy claim hashes
- [x] Local masked spreadsheet aggregates match all targets, including 69 distinct claims and 27 Source=999 claim rows; live denominator 1,147 confirmed
- [ ] Verify exact spreadsheet ingestion/report through the app — waiting for approved parser build and genuine signed-in acceptance
- [ ] Execute v2 SQL in disposable PostgreSQL before live approval/application — local test startup blocked by sandbox runuser failure; no live fallback
- [x] Read supplied Rejections_Report_ABC_masked.xlsx locally without importing records; all aggregate expected targets verified
