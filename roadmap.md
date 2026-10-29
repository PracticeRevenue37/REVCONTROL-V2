# Current request
- [ ] Payer contracts: dated contract setup, schedule/locality references, explicit reduction/modifier/carve-out terms.
- [ ] Expected payment: SQL calculation trace and contract-aware underpayment path with identical no-contract results.
- [ ] Contract variance/health: published-only practice analytics, masked payer export and Medicare benchmark comparison.
- [ ] Contract verification: synthetic Blue Cross golden parity, two-procedure reductions, access/rounding/immutability checks, cleanup and migration report.
- [x] Claim scrubber: isolated 837P/CSV intake and purpose-aware connector dispatch; shared references, no audit-engine changes.
- [x] Claim scrubber: persisted SQL 0–100 scores, top three reasons, own-practice exact-modifier 835 history and corrections.
- [x] Claim scrubber: risk worklist, versioned corrected/submitted tracking, audited masked export and weekly estimated prevention.
- [x] Claim scrubber: Summit TEST synthetic SQL scores 75/0 and correction 75→0; 20-line history and modifier exclusion; temporary rows cleaned. Responsive mocked UI flow and masked download pass; exact SQL in docs/CLAIM_SCRUBBER.md.
- [ ] Claim scrubber release verification — blocked: authorized owner/member/coder/admin app sessions and disposable CI database unavailable; real upload/connector journey, all-role tenant isolation, weekly eligible submission and full accessibility not certified.
- [ ] Claim scrubber full clearance — blocked: effective-dated payer enrollment, jurisdiction-specific LCD and unsupported specialty references absent; display Not evaluated and refuse Ready/submission, even at score 0.
- [x] Repair Turnstile failed-script recovery and verify one automatic retry, fallback and manual retry using synthetic browser failures; no account or database writes.
- [x] Launch fixes: inventory all 33 critical/high dependency alerts and apply seven range-compatible patches; fresh scan clears 17 rows. Full list and status in LAUNCH_SECURITY_REVIEW.md.
- [ ] Remaining dependency alerts: unpdf major/runtime migration (9 rows), MCP SDK exact-pin compatibility (5 rows), and SheetJS non-npm distribution migration (2 rows); blocked on separately validated risky upgrades, not forced.
- [x] Launch fixes: identify /mcp static get_app_info only; harden all 14 private registry gates and current coder-role checks, canonical MFA reset and access-log failure handling. Anonymous private route probes rejected; focused mocked authorization tests pass.
- [ ] Verify all handler-specific tenant/role and successful signed-in flows end-to-end — blocked on isolated owner/admin/coder role sessions; the static public /mcp warning remains until supported own-auth OAuth is configured or its removal is approved.
- [ ] Launch fixes: review the already-running deep scan when its completion notification arrives and address critical/high findings; do not publish.
- [x] Launch fixes: complete 390px homepage heading and branded report browser title verified; all 44 metadata-bearing routes inspected and REVLENS descriptions applied. Automatic compilation passes; nothing published.
- [x] Remove legacy blue/cyan dashboard colors, including dark-mode navigation, organization tabs, inputs and practice setup; isolated fields confirmed neutral in both themes, all behavior preserved.
- [x] Apply shared Flow Button effects to dashboard actions and icon controls, including settings/dialogs; preserve tabs/menu items and behavior. Isolated submit, disabled/loading, meaningful icons, dialog close, navigation, both themes and reduced motion pass; 8 regressions pass. Authenticated verification remains blocked by the existing session issue.
- [x] Remove dashboard outer frame and extend canvas edge to edge; isolated checks pass at 1670/1280/2100/390px in both themes, including sticky navigation, bottom sidebar pill, search/account/drawer and no overflow. Signed-in populated data remains unverified; no services changed.
- [x] Match dashboard to the new Finexy reference: floating pill navigation, icon sidebar, rounded gray app frame, orange-highlight metric cluster, three-column overview and functional recent-audit table; preserve real data and services.
- [x] Verify isolated reference layout and shell interactions at desktop/mobile in both themes; 12 regressions pass. Signed-in/populated-table behavior blocked by available session redirecting to login.
- [x] Make the practice sidebar REVLENS logo white, including collapsed and mobile navigation; keep other branding unchanged.
- [x] Modernize all practice/staff dashboard pages with shared glass navigation, persistent collapse, grouped menus, navigation search, account menus, premium cards/tables and reduced-motion support; preserve all services and business rules.
- [x] Verify isolated practice desktop/390px light/dark layout, collapse, drawer, search and account menus; 12 existing regressions pass, preview build OK.
- [ ] Verify authenticated practice/staff pages, synced theme preferences and unchanged data flows — blocked: supplied session redirects to login; no security gates bypassed or production writes performed. Full staff-page/axe coverage remains unverified.
- [x] Show the homepage hero's REVLENS mark in solid white; desktop, solid scrolled nav and 390px verified, preview build passes.
- [x] Restore the previous metallic 3D artwork on the homepage hero's right side; retain REVLENS branding elsewhere.
- [x] Replace old logo imagery with the supplied REVLENS logo, including hero artwork, shared portal/admin branding, auth, reports and favicon; public/logo image loading and mobile overflow verified, preview build passes. Signed-in pages inherit the shared logo; no authenticated actions changed or tested.
- [x] Match practice dashboard colors to the landing palette; isolated desktop/phone light/dark presentation checks and five regressions pass; audit behavior unchanged.
- [ ] Verify landing-matched dashboard with an active practice session — blocked: supplied session redirects to login; isolated presentation only verified.
- [x] Remove the copper sculpture from the homepage hero and place the uploaded 3D emblem on the hero's right side, blended into the dark-to-orange gradient; verify desktop/390px in both themes with no sideways scrolling.
- [x] Use the uploaded warm gradient image as the homepage hero background, remove the emblem's drop shadow and make the emblem read as part of the background; verify desktop/390px in both themes with no sideways scrolling.
- [x] Add shared Control Center-derived UI roles, scoped accents, Light/Dark/System headers, account-aware appearance preferences, practice left-menu settings and admin settings sections using existing services only; data rules unchanged.
- [x] Verify six public pages at desktop/390px in both themes (24 states), public axe checks, theme reload/System behavior and isolated admin layouts (20 checks); 19 regressions pass, preview build OK; document scope in TESTING_REPORT.md.
- [ ] Complete notification preferences, login history/approximate location, practice role-change service, structured export/account-deletion queues, admin branding/provider/security/feature controls and integration verification — blocked: existing services do not support these, and backend/data-rule changes are outside the permitted frontend scope.
- [ ] Verify all signed-in pages and account-synced preferences, MFA/password, retention confirmation/step-up/audit readback — blocked: authorized isolated practice/admin app sessions unavailable; no production mutations performed. Full chart/legacy theme and manual WCAG coverage not certified.
- [x] Fix BAA email privacy: exact synthetic failure reported, signer details/attachment removed, authenticated five-minute logged portal PDF download added; 27 local tests pass, testing report updated.
- [ ] Verify signed BAA portal download/audit readback live — blocked by absent isolated test-project credentials/app; no production email or storage writes performed.
- [x] Add guarded Playwright journeys at 1280px/390px, real verification inbox, print-PDF step-up, role/release/support checks and axe main pages. Python syntax and seven production-refusal tests pass; preview build passes.
- [ ] Execute Playwright/axe — blocked by absent test-project credentials, isolated app, role fixtures and email inbox. Both viewports reported BLOCKED; one critical keyboard code finding and three warnings documented; no UI behavior changed.
- [x] Separate-project harness, production-refusal guards, generator-only local tests, staged golden/RLS/20-run orchestration and TESTING_REPORT.md added. Original BAA-email failure corrected and re-run passed; live stages remain blocked; preview build passes.
- [ ] Complete separate-project security coverage and live execution — blocked: TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent; matching SQL connection, isolated app, generated tenants and real test-user sessions required. INSERT/relation-scoped RLS, sales PHI column projections, coder assignments, all-role log mutation, UI BAA, persistent limiter/lockout, expired step-up and complete log capture still require expansion; see testing report and integration README.
- [x] Add content validation/quarantine, private download-only server access, 300-second links, hash-chain backfill and integrity actions, 180-day retention setting and numeric report redaction, page security headers and outbound disclosure guards. No audit calculations changed.
- [ ] Complete data-security validation — blocked: no current authorized practice/admin session for live upload/download and integrity tests; no approved OCR for image notes; compressed PDF malware inspection and free-text PHI detection need a dedicated scanning/de-identification service. Automatic purge not exercised against real records.
- [ ] Harden authentication without changing audit calculations: mandatory TOTP for admin/coder/sales; optional practice MFA recommendation; login challenge/delay/lockout and hashed security events; 12-character passwords and leaked-password checks; 12-hour sessions and other-device sign-out; server-verified five-minute step-up for sensitive actions; endpoint-specific rate limits. Rate-limit implementation requires confirmation of the custom-limiter tradeoff.
- [x] Verify 26 file/disclosure/auth-policy/admin tests plus four parser regressions; 142 audit rows have valid hashes and links; public page headers present; anonymous download/integrity rejected; preview build passes. Leaked-password protection enabled and email confirmation preserved.
- [ ] Authentication release verification — blocked: no current authorized session; provider-wide minimum password length and direct-provider login bypass protections remain unverified; custom limiter is application-specific, not standard infrastructure. No production deployment performed.
- [x] Admin-only Control Center presentation: isolated orange/teal themes, operational panels, real aggregate endpoint, admin/MFA gate, empty monitoring states and confirmed fresh-code hourly/email actions. Practice access and audit calculations unchanged.
- [x] Verify isolated Control Center desktop/390px in both themes, no sideways scrolling; confirmation focus and disabled submit verified; four aggregate/access tests pass. Live endpoint rejects anonymous (401) and AAL1 (403).
- [ ] Live Control Center metrics and hourly/email actions end-to-end — blocked: available admin session requires the user's authenticator verification. No production jobs were run.
- [ ] Combined AI health, job health, login activity/15-minute chart, failed logins, suspicious alerts, locked accounts and complete error heatmap — blocked: current backend lacks the necessary telemetry histories; panels explicitly say unavailable.
- [ ] Retry-only bulk audits, bulk reference reload and chat pause — blocked: dedicated safe services/settings are absent; actions show Not connected. Hash-chain integrity action is now connected.
- [x] Redesign only the homepage hero and three-step strip with existing fictional sample data; six data tests pass, signup tracking and links verified, keyboard tooltips/focus and reduced motion verified, AA text contrast and no horizontal scrolling at desktop/390px in both themes.
- [x] Restyle the admin dashboard from the supplied light-sidebar reference using existing counts and activity data.
- [ ] Verify the admin redesign while signed in — blocked by the required authenticator step; isolated chart layout can be checked separately.
- [x] Rebuild the public hearing sample from fixed-seed fictional records; reconcile report totals, preserve the $2,500 FEP cap, and remove prior identifiers/contact details.
- [x] Match the floating chat icon and hover robot to the supplied blue-and-white robot reference; preview build passes. Signed-in visual check blocked by unavailable portal session.
- [x] Add robot greeting on floating chat-icon hover; signed-in hover, image, dismissal, keyboard focus, Escape and chat navigation verified.
- [x] Refresh Audit Guide from the robot reference; signed-in answer, history reload, new conversation, image preview/removal, focus and narrow layout verified. Build passes; full lint remains blocked by existing project-wide violations.
- [x] Match the supplied landing-page reference on the homepage; desktop/mobile, FAQ, signup and sample-report links verified; calculations unchanged.
- [x] Match the supplied practice-dashboard reference; charts/export and narrow-screen layout verified with the existing fictional sample, build passes.
- [ ] Verify redesigned dashboard with live practice data — blocked: available session is a staff admin requiring the user's authenticator code.
- [x] Adapt the uploaded About section design for the audit home page.
- [x] Apply theme-matched interaction states to public, practice, and admin controls without changing backend behavior.
- [x] Verify desktop/mobile appearance and preview checks.
- [x] Guided tour system (tours, Show me how, assistant links, ?tour=, stuck nudge)

# EMR / report gaps request
- [x] Guideline review section in report
- [x] Claim-by-claim appendix + payer-wise A/R table
- [x] System-wise export guide + Connect button
- [x] Clearinghouse/SFTP connection request screen
- [x] Public sample: block real data (dummy only)
- [x] PDF/report: mask patient names and account numbers
- [x] Duplicate replace (already exists)

# PRD pending items
- [x] Claude key connected (AI summary + chart review)
- [x] Full reference lists loaded (official CMS/OIG/X12 files)
- [x] Scheduled jobs live (hourly + monthly exclusion refresh)
- [x] Monthly exclusion reload split into short steps — verified live (80,544 rows)
- [x] Review 98 database permission warnings — needs approval — 35 fixed; remaining 61 are intended signed-in actions with own checks, 1 invite-page action, pg_net location, publish-lock table (service-only)
- [ ] Email service, Zoho CRM, booking link, SAM.gov key — blocked: user accounts/keys
- [ ] Vendor BAAs, legal review, certified-coder sign-off — blocked: user/business
- [x] Finish email work: signed BAA PDF stored on signing, owner/admin download (logged), BAA email to signer + owner once, real two-step on/off and password-changed notices (own session, server-checked), connected admin test email with "Sending domain not verified yet", one report-timing sentence everywhere. Unit tests pass.
- [ ] Live check: sign BAA, download, two-step on/off, password change against the real backend — blocked: no signed-in owner/admin test session available.

- [ ] Staging environment: create staging project + GitHub secrets per docs/ENVIRONMENTS.md (blocked: needs staging project and repository secrets)
- [x] Observability (PRD 18.3): Sentry relay with PHI scrubbing, JSON request/job logs, security events + admin login panels, /api/public/health + dashboard panel, throttled admin alerts (email/Slack) with staging test trigger.
- [ ] Observability live checks — blocked: SENTRY_DSN not set (forced test error unverified); no staging project to trigger alerts; alert email needs verified sending domain.

# Phase 1 – fixes before publish
- [x] Published-app compatibility review with migrations 0030–0034 (static review; queue empty)
- [x] Queue: cron only calls worker when a job waits; 5-min limit cancels the DB query, retries once; Admin queue list with ages
- [x] Migration numbering: supabase-source/migrations renumbered 0001–0038, unique, mirrors live
- [x] Client error endpoint: 30/min per IP, 8 KB cap
- [x] Payer names to confirm shown outside the score
- [x] Admin unlock for locked accounts
- [x] Script policy without 'unsafe-inline' (nonce + hash)
- [ ] Live signed-in checks of published app and new admin screens — blocked: needs publish + admin session with authenticator
- [ ] Fresh-database build of renumbered migrations — blocked: runs in CI (needs a pull request); not runnable here

- [x] Appeals workbench: letters per category, number check, status tracking + reminders, learned overturn rates in denial estimate, ZIP/CSV exports (test on Summit TEST org, clean up)
- [ ] Recovery ledger: finding->ledger lines, 835 auto-matching, Recovery page + dashboard card, ROI PDF/CSV, admin aggregate totals (synthetic 835 paying 5 denied lines)

## Zoho connector + monthly monitoring (Oct 2026)
- [x] Link "Touseef's Zoho CRM", switch CRM sync to connector, real admin status, read-only lead count, list data sent to Zoho
- [x] Monthly monitoring service (plan flag, 3rd-of-month runs, Trends, rule anomalies, alert centre/email/Zoho task) — after Zoho
