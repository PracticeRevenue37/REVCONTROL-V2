# REVLENS pre-launch scan — 27 Oct 2026

Scope: read-only scan of preview + live site (https://rcm-audit.lovable.app). Nothing was published and audit calculations were not changed.
Note: the live site is still the **previous published version**, so the Lighthouse scores and live-file checks don't include fixes made since then (phone heading, report title, CSV export).

## Summary

| Area                             | Result                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| App security scan (deep + quick) | 0 critical, 0 high. 1 deep-scan warning (CSV formulas) **fixed**. 8 warnings + 7 info remain (explained below)       |
| Dependency scan                  | 1 critical, 15 high, 10 moderate remain — all inside 3 packages that need risky upgrades (not forced)                |
| Server functions                 | All 14 private services reject sign-out callers (tested); no private function callable without login                 |
| Database                         | RLS on every table; no table readable signed-out; 6 signed-out-callable functions, all intended or harmless          |
| Secrets                          | No secret keys in frontend code or the live site's files                                                             |
| Public pages                     | 10 pages + 404: no broken links, no console errors, all titles/descriptions say REVLENS, no sideways scroll at 390px |
| Sitemap / robots                 | Both live and correct                                                                                                |
| Lighthouse                       | Home performance is low (35); other scores 93–100                                                                    |

## 1. Security scan

### App scan findings

| Level             | Finding                                                                                                                                                                                                                                             | What it affects                                                                                                               | Status                                                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Warn              | Spreadsheet formulas in encounter-list CSV export                                                                                                                                                                                                   | A practice member could upload a value like `=HYPERLINK(...)`, and it would run when a colleague opened the download in Excel | **Fixed**: cells starting with `= + - @` get a leading apostrophe; test `tests/csv-formula.test.ts` passes |
| Warn              | Public `/mcp` tool without sign-in                                                                                                                                                                                                                  | Gives out fixed app info only (`get_app_info`), never practice records                                                        | Left public on purpose                                                                                     |
| Warn ×7 / Info ×7 | "Access rule lets everything through" on fix_templates, help_articles, npi_lookups, questionnaire_questions, specialty_rules, ref_em_benchmarks, ref_lcd_codes, ref_carc_rarc, ref_hcpcs, ref_icd10, ref_mpfs, ref_ncci_mue, ref_ncci_ptp, ref_leie | **Signed-in users only** can read these. They hold public CMS/OIG reference lists and app templates, not practice data        | Acceptable; no change                                                                                      |

Database linter (lower level, no change made): 3 functions without a fixed search path, 1 extension in the public schema, and 7 tables locked with no rules (server-only security tables, which is intended). It also flags 71 signed-in-callable admin functions; these check the caller's role inside the function.

### Dependency scan (npm advisories) — remaining

| Package (version)                                                        | Critical | High | Moderate | What it affects                                                                                               | Why not fixed                                                                                                             |
| ------------------------------------------------------------------------ | -------- | ---- | -------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `unpdf` 0.12.1 (via `canvas` → `tar` 6)                                  | 1        | 8    | 3        | Tier 2 chart-note PDF text reading. Issues are in tar archive extraction, which the app never does at runtime | The fix needs `unpdf` 1.x (major upgrade, Node ≥22). PDF reading must be tested before upgrading                          |
| `xlsx` 0.18.5                                                            | —        | 2    | —        | Reading uploaded Excel files and reference data (prototype pollution, ReDoS)                                  | The patched version is only on SheetJS's own download site, not npm. Moving to it needs parse-regression tests            |
| `@lovable.dev/mcp-js` 3.0.4 (MCP SDK/server, hono, fast-uri, ip-address) | —        | 5    | 7        | The public `/mcp` info endpoint only                                                                          | The wrapper pins vulnerable versions, and its latest release (3.3.0) still does. Option: remove `/mcp` if it isn't needed |

17 earlier alerts (dompurify, undici, zod, js-yaml, body-parser, source-map-js, brace-expansion) were already cleared. Details are in `LAUNCH_SECURITY_REVIEW.md`.

## 2. Server functions and database

- **Private services** (`/api/public/fn/*`: get-download-url, manage-users, parse-file, chart-review, audit-action, start-audit, tier2, crm-sync, baa-download, email-test, daily-jobs, refresh-reference, send-email, run-audit) all pass the shared signed-in session check before any code loads. Role checks: admin only for email-test/daily-jobs/refresh-reference/send-email; owner or admin for baa-download; owner for start-audit; run-audit accepts only the internal service key. Covered by `tests/service-access.test.ts`, and 18 live signed-out requests were rejected with 401.
- **Other routes:** MFA, admin control, data security and assistant reject signed-out callers. Deliberately public: signup check, sample report, sitemap/robots, `/mcp` info. Cron/webhook routes require a secret.
- **Database:** RLS is on for all 70+ tables. No rule lets signed-out visitors read any table. Signed-out-callable functions: `invitation_info` (invite page, needs the secret token), `is_support_staff` / `staff_mfa_required` (return yes/no flags only), and `audit_chain_insert` / `security_write_rate` / `support_touch_ticket` (triggers, which can't be called directly). None expose data.
- **Residual risks:** signup check's CAPTCHA is optional, and its rate count isn't atomic. The booking webhook passes its secret in the URL.

**Result: no function is callable without login that isn't meant to be public.**

## 3. Secrets

- Frontend source: no service keys, AI keys or email-provider keys. All secrets are read only on the server.
- Live site: 150+ JavaScript files downloaded and searched. Only the publishable (public-by-design) key was found. No `service_role`, `sb_secret_`, Anthropic, Resend, Stripe or Lovable keys.

## 4. Public pages (desktop 1280 + phone 390)

| Page                                   | Title                                                 | Description has REVLENS | Console errors    | Phone sideways scroll |
| -------------------------------------- | ----------------------------------------------------- | ----------------------- | ----------------- | --------------------- |
| /                                      | REVLENS — Find the Revenue Your Claims Leave Behind   | yes                     | none              | none                  |
| /free-audit                            | Get your free audit · REVLENS                         | yes                     | none              | none                  |
| /sample-report, /sample-report/hearing | Harborlight Hearing Center, Springfield — … · REVLENS | yes                     | none              | none                  |
| /security, /privacy, /terms            | … · REVLENS                                           | yes                     | none              | none                  |
| /login, /signup, /reset                | … · REVLENS                                           | yes                     | none              | none                  |
| 404 page                               | Page not found · REVLENS                              | yes                     | expected 404 only | none                  |

- Internal links found on these pages: 9, all return 200 (none broken).
- `sitemap.xml` (live 200) lists 7 public pages. `robots.txt` allows the public site and blocks /app, /admin, /login, /signup and /reset.

## 5. Lighthouse (live site, mobile defaults)

| Page                   | Performance | Accessibility | Best practices | SEO | LCP   |
| ---------------------- | ----------- | ------------- | -------------- | --- | ----- |
| Home                   | **35**      | 93            | 100            | 100 | 5.2 s |
| /free-audit            | 76          | 100           | 96             | 100 | 3.7 s |
| /sample-report/hearing | 73          | 95            | 96             | 100 | 4.2 s |

Main causes:

- **Home:** a very long main-thread blocking time, most likely the always-running background animation and the animated 3D hero, plus render-blocking font/CSS. Two accessibility issues: one prohibited ARIA attribute and some low-contrast text.
- **Sample report:** heading levels skip, some small tap targets, and small print-style text.
- **Free audit:** images could be WebP and better sized.

Improving the home score means changing the hero/animation design, so it needs your approval.

## Remaining before launch

1. Decide on the risky upgrades: `unpdf` 1.x, SheetJS `xlsx` 0.20.3, and keeping or removing `/mcp`.
2. Approve home performance work: pause or lighten the background animation and hero 3D.
3. Fix two small accessibility items on home and heading order on the sample report.
4. Signed-in role testing with real test accounts (not done in this scan).
5. Verified sending domain and final legal text (from the earlier review).

## Re-scan after soft-launch follow-ups (2026-10-27)

- Live check: published again; at 390px on rcm-audit.lovable.app the homepage heading is 32px, fits (336px wide, no sideways scroll). `/mcp` returns 404.
- Dependency scan: **0 known vulnerabilities** in 40 production dependencies (SheetJS CDN tarball 0.20.3 cannot be scanned — watch advisories manually, medium).
- Security scan: 0 critical, 0 high. MCP warning cleared (server removed). Remaining: 7 warn + 7 info "open read rule" findings on reference tables (fix templates, help articles, NPI lookups, questionnaire questions, benchmarks, LCD codes, specialty rules, code/fee/exclusion lists). Signed-in read only, no practice data — low; awaiting decision.
- Onboarding: while "Accept real uploads" is Off, setup ends after the BAA and shows "Next step: our team will contact you to schedule your audit."

| Page                   | Performance | Accessibility | SEO | Best practices | LCP   | TBT                           |
| ---------------------- | ----------- | ------------- | --- | -------------- | ----- | ----------------------------- |
| Home                   | 32          | 97            | 100 | 100            | 6.4 s | 335 s (animation never idles) |
| /free-audit            | 75          | 100           | 100 | 96             | 3.8 s | 40 ms                         |
| /sample-report/hearing | 67          | 95            | 100 | 100            | 4.7 s | 20 ms                         |

Top fixes: (1) pause/lighten the homepage background animation and 3D hero on load and on phones; (2) defer the hero artwork and animation code until after first paint; (3) shrink the first-load script bundle (split vendor code); (4) preload the main font file; (5) on the sample report, defer charts below the fold.

Emails: failed sends are NOT retried automatically; retry only after the sending domain is confirmed verified.

## Re-scan after test-organization allowlist (2026-10-27, 15:48 UTC)

- Live site checked after publish: Reference data page has the SheetJS reminder and the practice page has the Test switch, so the newest version (patched libraries) is live. `/mcp` and `/.well-known/oauth-protected-resource` return 404. Phone heading at 390px: 32px, fits, no sideways scroll.
- Dependency scan: 0 known vulnerabilities (SheetJS 0.20.3 CDN tarball not scannable → quarterly reminder card in Reference data; medium).
- Security scan: 0 critical, 0 high. The "Public MCP server" warning came from an old leftover tool list file, not from the live site; that file is removed and the warning marked fixed. Remaining: 7 warn + 7 info open-read rules on reference tables (signed-in only, no practice data) — low, awaiting decision.
- New: "Test organization" flag (admin only, identity re-check, audit log). While "Accept real uploads" is Off, only Test practices can upload; this is enforced in the upload check the server and storage both use. Summit Dermatology Partners (fizarashid456@gmail.com) is marked Test. Real practices stay blocked.
