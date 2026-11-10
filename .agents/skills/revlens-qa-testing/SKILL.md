---
name: revlens-qa-testing
description: Full QA test run for Revlens (RCM Audit Lite). Use this skill whenever the user types "./Testing" (with or without an area after it), or asks to "run all tests", "QA check", "test everything", "pre-publish check" or "health check of the whole app". Runs every automated test, read-only database and security checks, compares the golden audit, and ends with a list of manual tests a person must do on screen.
---

# Revlens QA Testing (`./Testing`)

Follow `docs/PROJECT_RECORD.md` and the house rules. This skill **tests and reports**. It never fixes, changes data or publishes.

## 1. Commands

| Command            | What runs                                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `./Testing`        | Everything: sections 3–8, then the manual list (section 10)                                                                                               |
| `./Testing quick`  | Sections 3, 4 and 6 only (build, automated suites, database health)                                                                                       |
| `./Testing <area>` | Only that area. Areas: `auth`, `uploads`, `audit`, `golden`, `tier2`, `appeals`, `recovery`, `plans`, `email`, `ai`, `reference`, `security`, `isolation` |
| `./Testing manual` | Only the manual checklist (section 10), filled with today's dates and test accounts                                                                       |

## 2. Hard safety rules (never break these)

1. **Read-only on the live database.** Only `SELECT`. No insert, update, delete or migration. Tests that write data run only on a throwaway copy or inside a transaction that is rolled back.
2. **Never touch the Summit golden data** (Summit test practice). No uploads, no audits, no deletes there.
3. **Never publish**, never change code, settings, secrets or feature switches.
4. **Never send emails** and never create tickets, Zoho tasks or alerts.
5. **AI calls:** at most ONE tiny synthetic "ping" to Anthropic, and only in `./Testing ai` or `./Testing` (full). Never send patient data or chart text.
6. **No secrets, keys, tokens or PHI in the report.** Mask emails like `f***@gmail.com`.
7. **Don't fix failures.** Report them with evidence. Fixes happen only after the user approves.
8. If a test can't run (no environment, no sign-in, missing key), mark it **BLOCKED** with the reason. Never mark it PASS.

## 3. Build and code checks

| #   | Check                            | Pass when                                                                                     |
| --- | -------------------------------- | --------------------------------------------------------------------------------------------- |
| B1  | Production build                 | Builds with no errors                                                                         |
| B2  | Type check                       | 0 type errors                                                                                 |
| B3  | Lint                             | 0 errors (warnings listed)                                                                    |
| B4  | Migration copies match           | Drizzle migrations and `supabase-source/migrations` copies match (migration-copy test passes) |
| B5  | No secrets in the browser bundle | Only the public publishable key appears in built files                                        |

## 4. Automated test suites

| #   | Suite                                                                             | Pass when                                                                              |
| --- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| T1  | Main test suite (all files)                                                       | 0 failed; report passed / skipped counts and compare with the last run in `roadmap.md` |
| T2  | Bun-only files (golden audit, file readers)                                       | 0 failed                                                                               |
| T3  | File reader fuzz tests (837P, 835, CSV, PDF, DOCX)                                | 0 crashes; every broken file gets a clear reason                                       |
| T4  | Role isolation matrix (`tests/sql/role_isolation_matrix.sql`) on a throwaway copy | 0 failed; 0 skipped tables; report pass / info counts                                  |
| T5  | Upload limit, ZIP, PDF safety, duplicate and queue tests                          | 0 failed                                                                               |
| T6  | Tier 2 note intake, AI preflight and review-queue tests                           | 0 failed                                                                               |
| T7  | Plan rules and Free-report trimming tests                                         | 0 failed                                                                               |
| T8  | Login wait / lockout and two-step tests                                           | 0 failed                                                                               |
| T9  | Email grouping and 400-a-day warning tests                                        | 0 failed                                                                               |

If any suite needs an environment this workspace doesn't have, mark it BLOCKED and say where it does run (for example GitHub checks).

## 5. Golden audit (read-only)

1. Find the newest **completed** audit on the Summit test practice.
2. Compare every figure with `docs/golden_expected.json` (authoritative: Blue Cross underpayment 130 lines / $861.02).
3. Show a table: metric → expected → actual → PASS / FAIL, plus each engine's run time.
4. If any audit engine, engine SQL or engine input changed after that audit, write: **"Golden audit is out of date — a person must start a new audit (see manual M10)."**

Key figures to include: claims 1,429 / lines 1,913; denial rate Blue Cross 13.73% and Medicare 7.63%; days in A/R 45.7; A/R over 90 21.21%; net collection 78.94%; modifier 25 Alice 96.62% / Bob 61.86%; E/M 99214+99215 Alice 71.01% / Bob 13.54%; duplicates 6; missing diagnosis 10; two primary biopsies 8; 17004 + 17000 5; Blue Cross underpayment 130 / $861.02.

## 6. Database health (read-only)

| #   | Check                                                        | Pass when                                                                  |
| --- | ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| D1  | Row-level security                                           | ON for every table in `public`                                             |
| D2  | Visitor (anon) table rights                                  | None, except `status_incidents`                                            |
| D3  | SECURITY DEFINER functions                                   | Every one has a fixed `search_path`                                        |
| D4  | Functions callable by signed-in users without a caller check | None new since the last review (list any)                                  |
| D5  | Storage buckets                                              | None public                                                                |
| D6  | "Accept real uploads"                                        | OFF for real practices; list which practices are marked Test               |
| D7  | Staff two-step                                               | Every admin, coder and sales user has a verified authenticator             |
| D8  | Admin accounts                                               | At least 2 active admins (warn if only 1)                                  |
| D9  | Stuck work                                                   | 0 audits running > 15 min, 0 files parsing > 10 min, 0 stuck jobs          |
| D10 | Queues                                                       | Upload queue and Tier 2 review queue depth; anything waiting > 1 hour      |
| D11 | Audit log integrity                                          | Hash chain verifies                                                        |
| D12 | Open security alerts                                         | List by kind                                                               |
| D13 | Plan settings                                                | Three plans present; limits and feature grid filled; `free_report_trim` ON |
| D14 | Repeat free-audit check                                      | Report whether the switch is ON or OFF                                     |

## 7. Operations health (read-only)

| #   | Check                    | Pass when                                                                                                                              |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | Live health check        | All parts OK; explain any "degraded"                                                                                                   |
| O2  | Email, last 24 h         | Sent / failed by type; delivery ≥ 90%; below the 400-a-day warning                                                                     |
| O3  | AI                       | Last success and last failure times; active prompt versions and their models; in full runs, one synthetic ping (pass / fail code only) |
| O4  | AI model retirement      | No active model within 30 days of retirement; list dates                                                                               |
| O5  | Reference data           | OIG, SAM, NCCI, ICD-10, MPFS, CARC/RARC: last load, row count, status (Up to date / Due soon / Overdue)                                |
| O6  | SAM.gov nightly reload   | Last run finished, version, rows, duration                                                                                             |
| O7  | Scheduled jobs           | Hourly, nightly, monthly jobs active; last run time and result                                                                         |
| O8  | Server errors, last 24 h | Count by function and error code (no PHI)                                                                                              |

## 8. Security checks

| #   | Check                 | Pass when                                                                                                       |
| --- | --------------------- | --------------------------------------------------------------------------------------------------------------- |
| S1  | Security scan (fresh) | No critical or high findings; list new ones                                                                     |
| S2  | Dependency scan       | 0 known vulnerabilities; note SheetJS is checked by hand                                                        |
| S3  | Live security headers | CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy present on pages and API routes   |
| S4  | Live Turnstile key    | Live site serves the real key, not a test key                                                                   |
| S5  | HTTPS                 | HTTP redirects to HTTPS                                                                                         |
| S6  | Public endpoints      | Only health, Turnstile config, SSO check, error reports, signup check and pricing are reachable without sign-in |
| S7  | Exposed files         | No `.env`, `.git`, or full source maps on the live site                                                         |

## 9. Report format

Start with one line: **"QA run [date time Karachi]: X passed, Y failed, Z blocked."**

Then one table per section (3–8): `# | Check | Result (PASS / FAIL / BLOCKED / WARN) | Evidence`.

Then:

- **Failures:** each with what failed, evidence, severity (Critical / High / Medium / Low) and a suggested fix. **Do not apply the fix.**
- **Compared with last run:** new failures, fixed items, changed test counts.
- **Not checked:** anything skipped and why.

Finish with section 10 (manual tests), always.

## 10. Manual tests (a person must do these on screen)

Always end the report with this list. Mark each as **Due** (never done or affected by changes since the last run) or **OK last on [date]** if the user reported it earlier. Use only TEST practices; never real patient data.

### Sign-in and accounts

- **M1 Login and two-step:** sign in with a real authenticator code; wrong password 3 / 5 / 6 times shows 1 / 2 / 3-minute waits with a matching countdown.
- **M2 Admin unlock:** lock a spare test account (10 wrong tries) and unlock it from Admin → Users.
- **M3 Recovery codes:** "Regenerate recovery codes" asks for a code; one recovery code works once only.
- **M4 Inactive user:** make a user inactive; they are signed out at once.

### Email (needs a real inbox)

- **M5 Emails arrive:** welcome / verification, password reset, support reply, upload problem. Check inbox vs spam, the From name, links only, and no patient details.
- **M6 Upload-problem grouping:** one failed batch upload gives one email, not one per file.

### Uploads (Upload Lab TEST only)

- **M7 Test pack:** upload folders 01–08 of the upload test pack and compare with `upload_tests_expected.md`. The 835 with a bad segment count must be refused or flagged; never extract the safety ZIPs on your own computer.
- **M8 Re-upload cases:** same file again, same name / different content (Keep both and Replace), 835 + CSV overlap, new month, ZIP containing an already-uploaded file. Compare counts with the expected table.
- **M9 Limits:** a 101-file batch and the daily limit message.

### Audit and reports

- **M10 Golden audit:** start a new audit on the Summit test practice when section 5 says it is out of date; then run `./Testing golden`.
- **M11 PDF report:** download it; patient names and account numbers masked on every page.
- **M12 Free vs paid:** in Upload Lab, switch the plan Free → Complete; Free shows top 3 findings in full and the rest as title + amount; compliance findings always full.

### Tier 2 (needs a working Anthropic key)

- **M13 Notes upload:** upload the 2e95da86 chart notes; correct number saved; "Not available" visits skipped.
- **M14 Start review:** while the AI is down the button is disabled with the hint; when the AI works, progress "X of N reviewed"; compare results with `docs/tier2_expected.json`.

### Appeals and Recovery (Summit test practice, script steps 1–4 only)

- **M15 Appeals flow:** generate letter, download PDF, checklist, Sent, Pending, close as Won / Partly won / Lost (keep open) / Lost (write off); compare totals with the script.
- **M16 Recovery page:** totals match the script after each step.

### Admin

- **M17 Exclusion queue:** buttons stay disabled until a note is written; "Confirm match" asks "Are you sure?"; "Reverse confirmed match" works and is logged.
- **M18 Support round trip:** practice sends a question (patient-details warning appears for "Account 123456"); admin replies; practice sees "Support replied".
- **M19 Admin pages:** Dashboard, Plans & limits, Upload limits, "Choose a practice" messages on Payer contracts, Claim scrubber and Appeals.

### Look and feel

- **M20 Phone (390 px) and tablet:** no page scrolls sideways.
- **M21 Light and dark mode:** all text readable; disabled buttons look disabled and show why.
- **M22 Pricing page:** three cards and the comparison table.

### Outside checks (by a person, monthly)

- **M23 Public scanners:** securityheaders.com (A), SSL Labs (A), Mozilla Observatory (B+ or better).
- **M24 Email domain records:** SPF, DKIM, DMARC for the sending domain (once our own domain is used).
- **M25 External penetration test:** yearly, and before real patient data.
