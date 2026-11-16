# WCAG 2.1 AA — initial review, 16 November 2026

No fixes applied yet; awaiting code plan approval. These are initial checks, not AA certification.
Accessibility Review skill shaped the review.

## Public-page status

| Page | Status | Evidence / remaining work |
|---|---|---|
| `/` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/free-audit` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/pricing` | Left | scrollable-region-focusable; fix required. |
| `/sample-report` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/sample-report/dermatology` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/sample-report/hearing` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/security` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/privacy` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/terms` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/api-docs` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/status` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/login` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/signup` | Left | link-in-text-block; fix required. |
| `/reset-password` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/accept-invite` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |
| `/mfa` | Left | Initial automated A/AA checks clear at sampled widths; keyboard/error/zoom/theme checks remain. |

Homepage early contrast failures disappeared after scroll/reveal animations settled. No homepage change is justified by those initial results.
All public database/action calls were intercepted; no hosted writes or emails. Public dynamic plan/status data was absent, so populated coverage remains required.

## Signed-in page status

All signed-in pages remain Left until their expected synthetic screen state, keyboard/errors/zoom/themes are exercised. Existing synthetic auth can be reused; real session/security acceptance is not claimed.

| Page | Status |
|---|---|
| `/app/alerts` | Left — rendered coverage pending |
| `/app/appeals` | Left — rendered coverage pending |
| `/app/assistant/$threadId` | Left — rendered coverage pending |
| `/app/assistant` | Left — rendered coverage pending |
| `/app/audits/$runId/report` | Left — rendered coverage pending |
| `/app/audits/$runId/sample` | Left — rendered coverage pending |
| `/app/audits/$runId/status` | Left — rendered coverage pending |
| `/app/audits` | Left — rendered coverage pending |
| `/app/baa` | Left — rendered coverage pending |
| `/app/claims` | Left — rendered coverage pending |
| `/app/contracts` | Left — rendered coverage pending |
| `/app/enterprise` | Left — rendered coverage pending |
| `/app` | Left — rendered coverage pending |
| `/app/onboarding` | Left — rendered coverage pending |
| `/app/questionnaire` | Left — rendered coverage pending |
| `/app/recovery` | Left — rendered coverage pending |
| `/app/settings` | Left — rendered coverage pending |
| `/app/support` | Left — rendered coverage pending |
| `/app/trends` | Left — rendered coverage pending |
| `/app/unlock` | Left — rendered coverage pending |
| `/app/upload/$fileId/map` | Left — rendered coverage pending |
| `/app/upload` | Left — rendered coverage pending |
| `/app/whats-new` | Left — rendered coverage pending |
| `/admin/account` | Left — rendered coverage pending |
| `/admin/appeals` | Left — rendered coverage pending |
| `/admin/audit-log` | Left — rendered coverage pending |
| `/admin/audits/$runId/report` | Left — rendered coverage pending |
| `/admin/claims` | Left — rendered coverage pending |
| `/admin/connections` | Left — rendered coverage pending |
| `/admin/contracts` | Left — rendered coverage pending |
| `/admin/enterprise` | Left — rendered coverage pending |
| `/admin/exclusions` | Left — rendered coverage pending |
| `/admin` | Left — rendered coverage pending |
| `/admin/orgs/$orgId` | Left — rendered coverage pending |
| `/admin/orgs` | Left — rendered coverage pending |
| `/admin/plans` | Left — rendered coverage pending |
| `/admin/product` | Left — rendered coverage pending |
| `/admin/prompts` | Left — rendered coverage pending |
| `/admin/provider-duplicates` | Left — rendered coverage pending |
| `/admin/qa/$encounterId` | Left — rendered coverage pending |
| `/admin/qa` | Left — rendered coverage pending |
| `/admin/recovery` | Left — rendered coverage pending |
| `/admin/reference` | Left — rendered coverage pending |
| `/admin/repeat-audits` | Left — rendered coverage pending |
| `/admin/security` | Left — rendered coverage pending |
| `/admin/settings` | Left — rendered coverage pending |
| `/admin/support` | Left — rendered coverage pending |
| `/admin/users` | Left — rendered coverage pending |

## Confirmed source findings

- Admin AuditLog: organization/action/from-date/to-date labels missing.
- Admin EngineSettings: setting value inputs unnamed.
- Admin QaQueue: practice filter unnamed.
- Admin OrgDetail: publish change-note textarea placeholder-only.
- Shared Field overwrites caller aria-describedby; merge IDs.
- Shared Segmented tab semantics lack roving keyboard focus and relationships; use correct semantics for filter controls and real panels.
- Practice Dashboard Opportunity areas skips h2.
- Admin Reference async import errors lack announcements.
- ColumnMap custom scroll region lacks keyboard/label support.
- Narrow control-stack grid may clip at zoomed/mobile widths; verify before changing.

## Not done / risks

No database, application code, settings or publication changes. No full offline suite run because code is unchanged.
AA cannot be certified from axe alone; manual screen-reader and genuine signed-in integration remain distinct from synthetic browser testing.
