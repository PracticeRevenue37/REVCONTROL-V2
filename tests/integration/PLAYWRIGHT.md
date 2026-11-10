# Playwright role journeys and Accessibility Review

Run **`bun tools/run_playwright_suite.ts`**. The guarded launcher refuses missing credentials, production deployments, the current preview and an unmatched app/backend pair. Python Playwright uses the preinstalled Chromium; axe-core is installed locally. Results append to `TESTING_REPORT.md`. No app behavior is changed.

Required safety values are documented in `README.md`: TEST_SUPABASE_URL, TEST_SUPABASE_SERVICE_KEY, TEST_PROJECT_IS_DISPOSABLE, TEST_APP_URL, TEST_APP_BACKEND_URL and TEST_PUBLISHABLE_KEY. Add:

- `TEST_E2E_FIXTURES`: private JSON path, never commit it.
- `TEST_EMAIL_INBOX_DIR`: private directory for actual verification messages from the isolated mail sink. Each expected file is JSON with `verification_url`. Do not use admin auto-confirm or generated links as a replacement for delivered email verification.

Fixtures have `synthetic_generator: "tools/generate_synthetic_data.py"`, `storage_key` (the isolated browser client's session key), and separate `1280` and `390` blocks. Each block needs:

```text
new_owner: { name, email, password, phone, practice, provider_count,
             pm_system, inbox_file } # fresh account per width, not pre-confirmed
member, coder, admin, sales: { email, password, totp_secret (internal roles only) }
member_upload_id, member_upload_name
encounter_id, qa_provider, locked_run_id
support_subject # unique per width, created by owner and answered by admin
exclusion_subject, exclusion_run_id # unresolved then confirmed, unpublished Tier 2
sales_org_name, sales_org_id, sales_run_id
synthetic_phi_values # generated patient names, accounts, DOB and member IDs
```

Seed only generated synthetic records; a coder encounter needs at least three open findings and another incomplete encounter to hold release. Internal actors require enrolled TOTP; the test logs in through the UI and verifies real codes, not forged AAL2 claims. Prepared member/sales fixtures need readable positive-control records, including generated names for negative assertions. Owner signup creates a fresh practice and uploads generated 837P, 835 and A/R CSV (all required Tier 1 data). Isolated email delivery must write verification messages to the inbox; disable real CRM/email recipients/paid external actions outside the test project.

## Assertions and artifacts

- Owner signs BAA only after scrolling, saves profile/providers, uploads generated files, starts audit, opens report, performs fresh password step-up, verifies names/accounts absent in print copy, creates an actual Letter PDF, and sends support.
- Member sees a real uploaded row but no Remove file button; direct `delete_file` call must be rejected.
- Coder enters a real QA queue row, accepts/edits/rejects with response and displayed-decision checks. Incomplete Tier 2 release must fail and have no published-report readback.
- Admin replies and practice owner reads both “Support replied” and the actual message. Security center must render, and unresolved/confirmed exclusions keep the release blocked with readback.
- Sales reads organizations and searches rendered organization/report/upload/QA views for the supplied synthetic PHI markers. This is scoped UI coverage, **not proof of “no PHI anywhere”**; API/column RLS tests remain separate.
- Axe runs WCAG A/AA checks on public and authenticated main pages in both viewports. Report lists rule IDs and critical/warning/info node counts, never raw DOM/PHI. Serious and moderate findings are warnings; minor findings are info. All violations fail the check. Manual keyboard/screen-reader testing remains necessary.
- Masked PDFs are temporary at `/tmp/browser/test-project-e2e/`. The product currently opens the browser print dialog; the test verifies that path and saves its print layout. It does not pretend the app returns a downloadable PDF response.

Credentials, verification links and TOTP secrets are never printed or written into screenshots/traces. No screenshot is taken during sign-in. Do not store storage state. The runner has a ten-minute limit; longer audit execution needs separate bounded runs and is never counted as passed on timeout.

## Current status

Separate test-project values are absent, so both viewport journeys and axe execution are **BLOCKED**, not skipped/passed. Python syntax and production-refusal unit tests can be checked locally without connecting to any backend.

Read-only code review found a critical keyboard issue in `src/pages/admin/QaReview.tsx`: finding selection uses a clickable non-interactive div with no keyboard role; keyboard users cannot select arbitrary findings by focusing them. Warning: its `min-w-[960px]` wrapper is likely to overflow 390px. Warning: UploadCenter report-type selector and QaQueue practice filter lack associated accessible labels. These are code findings, not executed axe results; no UI fixes are included in this test-only request.
