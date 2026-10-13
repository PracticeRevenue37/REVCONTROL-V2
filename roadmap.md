# Current request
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
