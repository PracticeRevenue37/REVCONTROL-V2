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
- [ ] Publish preview changes — held per standing rule (Fiza publishes herself)
