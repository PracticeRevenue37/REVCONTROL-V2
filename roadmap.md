# Current request
- [ ] Admin-only Control Center: orange/teal light and dark presentation, real aggregate KPIs, upload/service panels, MFA, secure actions, login activity, audit trends, roles and integration errors; require MFA without changing practice access.
- [ ] Verify Control Center desktop/390px, data sources, action safeguards; report any unavailable telemetry or blocked verification.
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
