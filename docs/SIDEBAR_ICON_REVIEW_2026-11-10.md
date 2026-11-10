# REVLENS — Sidebar icon review — 10 November 2026

## Staff before → after
Repeated current icons are marked **duplicate**.

| Page | Current | After | Section |
|---|---|---|---|
| Dashboard | Gauge | Gauge | Operations |
| Organizations | Building2 **duplicate** | Building2 | Operations |
| Support inbox | LifeBuoy | LifeBuoy | Operations |
| Recovery totals | HandCoins | HandCoins | Operations |
| QA queue | ClipboardCheck **duplicate** | ClipboardCheck | Review |
| Appeals | Gavel | Gavel | Review |
| Claim scrubber | ClipboardCheck **duplicate** | ListChecks | Review |
| Payer contracts | FileText | FileSignature | Data |
| Review queue (exclusions) | UserX **duplicate** | UserX | Review |
| Reference data | Database | Database | Data |
| Data connections | Plug | Plug | Data |
| Duplicate providers | UserCog | CopyCheck | Review |
| Repeat free audits | UserX **duplicate** | History | Review |
| Plans & limits | Tags | Tags | Settings |
| Settings | SlidersHorizontal **duplicate** | SlidersHorizontal | Settings |
| Prompt versions | MessageSquareCode | MessageSquareCode | Settings |
| Users | Users | Users | Settings |
| Groups & partners | Building2 **duplicate** | Network | Settings |
| Product operations | SlidersHorizontal **duplicate** | PanelsTopLeft | Settings |
| Audit log | ScrollText | ScrollText | Data |

## Practice before → after
| Page | Current | After | Section |
|---|---|---|---|
| Dashboard | Gauge | Gauge | Operations |
| Audits and reports | FileBarChart **duplicate** | FileBarChart | Review |
| Appeals | Gavel | Gavel | Review |
| Claim scrubber | ListChecks **duplicate** | ListChecks | Review |
| Payer contracts | FileBarChart **duplicate** | FileSignature | Data |
| Recovery | HandCoins | HandCoins | Operations |
| Trends | LineChart (TrendIcon alias) | LineChart | Operations |
| Alerts | BellRing | BellRing | Operations |
| Upload center | UploadCloud | UploadCloud | Data |
| Practice setup | ListChecks **duplicate** | ListTodo | Data |
| Workflow questions | ClipboardList **duplicate** | ClipboardList | Data |
| Settings | Settings | Settings | Settings |
| Groups & partners | ClipboardList **duplicate** | Network | Settings |
| Help & support | LifeBuoy | LifeBuoy | Operations |
| What's new & feedback | Megaphone | Megaphone | Operations |
| Unlock more (conditional) | Sparkles | Sparkles | Operations |


## Verification

- All 20 staff and 16 practice definitions (including conditional Unlock more) use distinct icons within their portal. Duplicate regression tests: 2 passed.
- Synthetic desktop 1440px light/dark rendering checked for both portals; every page link retains its title tooltip. Four section headings visible. 1024px has desktop sidebar; 390px uses working drawer, with no page overflow.
- Vitest: 811 passed, 4 skipped; Bun parser/client checks: 6 passed. Initial all-Vitest command hit 3 Bun-runner import errors; corrected runner passes. Database golden integration was not run (no isolated TEST backend).
- Changed-file lint clean; preview build OK.
- No SQL, switch, real account data or publication changes. Real uploads checked OFF before changes. Synthetic navigation verification does not certify server permissions.

Files: AdminLayout.tsx, PortalLayout.tsx, DashboardWorkspace.tsx, workspace-theme.css, tests/sidebar-icons.test.ts, roadmap.md and this review.
