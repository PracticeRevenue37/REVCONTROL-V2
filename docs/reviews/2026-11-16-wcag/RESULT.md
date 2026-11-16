# WCAG 2.1 AA — preview result, 16 November 2026

Accessibility Review skill used. Code-only changes; no database/settings/auth-policy changes or publication.

## Results and limits

- 32 initial public route/width scans, 102 initial portal route/width scans. Public reads/actions and portal reads/actions intercepted with synthetic responses only.
- 12 settled public rechecks (home/signup/pricing at 1280/640/390/320): zero axe A/AA violations.
- 36 final targeted portal visits at 1440/390/640/320/1024/1280 with Light/Dark/System selection: zero axe A/AA violations.
- 16 focused regression tests passed, zero failed. Full offline suite not run.
- Expanded all-route/all-size run exceeded the 600-second limit; it was stopped, not counted as passed.
- **Not AA certification**: most portal screens lacked nonempty route-specific fixtures; full keyboard/200% true-browser-zoom/error/populated-theme coverage remains Left. 640/320 viewport tests are reflow proxies, not proof of browser zoom. No manual screen-reader certification.

## Public pages

| Page | Status | Coverage / remainder |
|---|---|
| `/` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/free-audit` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/pricing` | Fixed | Confirmed issue fixed; settled 1280/640/390/320 axe/reflow rechecks clear. |
| `/sample-report` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/sample-report/dermatology` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/sample-report/hearing` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/security` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/privacy` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/terms` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/api-docs` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/status` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/login` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/signup` | Fixed | Confirmed issue fixed; settled 1280/640/390/320 axe/reflow rechecks clear. |
| `/reset-password` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/accept-invite` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |
| `/mfa` | Left | Initial desktop/phone axe clear (homepage settled recheck clear); full focus/error/zoom/themes remain. |

## Portal pages

Fixed means the named issue was fixed and checked where indicated, not whole-page certification. Left means further populated/interaction acceptance is required.

| Page | Status | Coverage / remainder |
|---|---|
| `/app/alerts` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/appeals` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/assistant/33333333-3333-4333-8333-333333333333` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/assistant` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/audits/33333333-3333-4333-8333-333333333333/report` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/audits/33333333-3333-4333-8333-333333333333/sample` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/audits/33333333-3333-4333-8333-333333333333/status` | Fixed | Final six layout/theme scans clear; nonempty fixtures and full keyboard/errors/zoom still incomplete. |
| `/app/audits` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/baa` | Fixed | Final six layout/theme scans clear; nonempty fixtures and full keyboard/errors/zoom still incomplete. |
| `/app/claims` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/contracts` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/enterprise` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app` | Fixed | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/onboarding` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/questionnaire` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/recovery` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/settings` | Fixed | Final six layout/theme scans clear; nonempty fixtures and full keyboard/errors/zoom still incomplete. |
| `/app/support` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/trends` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/unlock` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/upload/33333333-3333-4333-8333-333333333333/map` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/upload` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/app/whats-new` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/account` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/appeals` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/audit-log` | Fixed | Final six layout/theme scans clear; nonempty fixtures and full keyboard/errors/zoom still incomplete. |
| `/admin/audits/33333333-3333-4333-8333-333333333333/report` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/claims` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/connections` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/contracts` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/enterprise` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/exclusions` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/orgs/33333333-3333-4333-8333-333333333333` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/orgs` | Fixed | Final six layout/theme scans clear; nonempty fixtures and full keyboard/errors/zoom still incomplete. |
| `/admin/plans` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/product` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/prompts` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/provider-duplicates` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/qa/33333333-3333-4333-8333-333333333333` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/qa` | Fixed | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/recovery` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/reference` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/repeat-audits` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/security` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/settings` | Fixed | Final six layout/theme scans clear; nonempty fixtures and full keyboard/errors/zoom still incomplete. |
| `/admin/support` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |
| `/admin/users` | Left | Initial two layout/theme scans only; nonempty fixtures and interactions incomplete. |

## Code changes

- Signup login link underlined; pricing comparison and mapping/BAA scroll regions named and focusable.
- Admin audit-log filters/dates, engine-setting values, QA practice filter and report change note named; change note required state exposed.
- Shared Field retains existing description IDs; shared section controls use pressed groups and Arrow/Home/End navigation instead of orphan tab roles.
- Dashboard heading corrected to h2 with existing 12px styling preserved.
- Shared admin badge foreground uses ink on orange for readable contrast; BAA light correspondence retains readable labels, checkbox text and footer links in Dark mode.
- Audit-status inline sample link underlined.

## Left findings and next verification

- Historical Reference errors already coexist with an announced async operation Alert; no duplicate assertive row announcement added. Verify once-only error announcements with explicit populated fixtures.
- EngineSettings populated values and OrgDetail report-note dialog need nonempty fixture/browser readback despite source fixes.
- Full keyboard focus order, menu/modal return, actual 200% zoom, clipped-content visibility, all populated charts/rows, every error branch and System-dark preference remain incomplete.
- Parameterized report/sample/map/QA/org screens used synthetic identifiers but incomplete data: never counted as passed.
- Shared tab keyboard behavior has code support but full automated interaction regression is still pending.
- AGENTS architecture note could not be added because the user-owned file is at its size budget; no existing rules shortened.

## Files touched

`src/pages/public/Signup.tsx`, `Pricing.tsx`; `src/pages/admin/AuditLog.tsx`, `EngineSettings.tsx`, `QaQueue.tsx`, `OrgDetail.tsx`; `src/pages/portal/Dashboard.tsx`, `ColumnMap.tsx`, `Baa.tsx`, `RunStatus.tsx`; `src/components/ui/Field.tsx`, `Tabs.tsx`; `src/styles.css`, `src/workspace-theme.css`; review documents and roadmap.

No SQL, secrets, email, ledger, QA start or publication. Missing fixture contracts are the primary blocker to full per-page acceptance.
