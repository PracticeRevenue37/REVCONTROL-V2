# Distinct portal sidebar icons

## Scope
- Staff currently has 20 page entries (not 19); practice has 15 plus the conditional Unlock more entry.
- Require unique page icons within each portal, preserving routes, role/plan visibility and all page behavior. The same page concept may retain its icon across portals.
- Keep page-name hover tooltips and accessible names. Add compact Operations / Review / Data / Settings section dividers to both sidebars, retaining scrolling and the bottom help/sign-out controls.

## Staff before → after
Repeated current icons are marked **duplicate**.

| Page | Current | Proposed | Section |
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
| Page | Current | Proposed | Section |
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

## Implementation and verification
- Update AdminLayout and PortalLayout icon assignments and groups; update shared DashboardWorkspace and existing workspace CSS only for divider presentation.
- Add a regression test against actual sidebar definitions that fails on duplicate icon assignments, including conditional practice navigation.
- Run tests and changed-file lint; verify synthetic staff/practice sidebar rendering, desktop light/dark screenshots, and phone/tablet overflow. Report screenshot evidence and before/after table.
- No SQL, database changes, feature switches, audit math or publication. Check real uploads remains OFF before implementation.