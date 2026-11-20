# RevControl extra features

## Shared acceptance rules
Synthetic TEST practices only; real uploads remain off. SQL, setup and cleanup require Fiza's explicit go after review. No real-practice switches, publication or outbound messages during acceptance. Approved email recipients are plus-addresses of revlensucontrolbilling@gmail.com only. Audit checks, calculations, existing tenant policies and Summit golden 130 lines / $861.02 remain unchanged. UI mocks and offline tests are not database, permission or delivery acceptance.

## Trends
Shows up to 12 published monthly points: payer denial rate, days in A/R, net collection rate, underpayments and practice score.
Roles: practice owner/member for their practice; authorized staff through their permitted practice pages.
Gate: monitoring plan feature, Complete (legacy Monitoring alias); published monthly data for practice users.
Checks: two synthetic months and six-month baseline, exact saved figures, latest report version, missing values not invented, failed reads visible, cross-practice and unpublished reads refused.

## Alerts
Rules-only monthly changes with supported CARC/CPT/payer drivers and suggested actions; acknowledge, resolve and reopen.
Roles: practice owner/member; assigned reviewer/admin where permitted, with staff publication visibility.
Gate: monitoring/Complete; practice reads require published month.
Checks: target crossings, more than two standard deviations, denial increase at least four percentage points; correct driver; persisted status readback; tenant isolation; no PHI/dollars in outbound messages. Product alerts are distinct from admin operational alerts.

## Payer contracts
Immutable effective-dated payer rates, Medicare locality, modifiers, reductions, carve-outs, per-line expected-allowance explanations and contract-health benchmarks.
Roles: owner/admin manage existing contract workflows; members read/export their practice; coder read only where assigned and permitted, not HTTP save/import; sales cannot manage contracts. Admin manages locality/benchmark settings.
Gate: contracts plan feature, Complete, verified tenant access and fresh verification for sensitive operations.
Checks: exact dates, overlap rejection, missing locality/rates, ordered reductions and rounding, immutable published evidence; no-contract golden parity; full masked export count equals aggregate count. Partial exports must be refused.

## Contract Underpayment Recovery
Separate proposed paid add-on for billing clients, reusing contracts, Appeals and Recovery; compares expected allowance with allowed amount, excluding patient cost-sharing. Fees require actual additional cash evidenced by 835, never identified estimates.
Roles: admin sets contracts/client fee; authorized practice users view own findings/recoveries/statements; coder/admin perform authorized appeals.
Gate: separate explicit approval and TEST-only rollout; no charging or billing activation now.
Checks: synthetic two-procedure reduction, no-contract golden parity, immutable versions, later 835 evidence, exact fee/statement reconciliation; missing evidence never guessed. Service/statement acceptance remains pending.

## Quick Wins
Up to five deterministic actionable findings with estimated/screening dollars; Free receives titles/count only.
Roles: authorized report viewers, within existing role and tenant access.
Gate: quick_wins, currently off; saved report payload and Free report trimming.
Checks: off/on TEST-only payload, deterministic ordering, no Free identifiers/fixes/amounts, web/print parity, unchanged headline and audit math.

## Claim scrubber
Separate unsubmitted-claim drafts, rules-only 0–100 priority index, top three reasons and coverage; corrections, recheck and marked-submitted state.
Roles: own-practice owner/member; assigned coder/admin for authorized practices; sales refused.
Gate: claim_scrubber plan feature, Essentials/Complete; existing upload/BAA/session controls.
Checks: CSV/837 parsing through stored draft/evaluation; missing coverage cannot become Ready at score zero; approved scoring weights/history threshold; revision races refused; masked export; no audit-input, finding or payment-link mutation.

## Monthly monitoring
On the third, queues the last complete month when fresh data exists; links previous run, computes metrics and holds risky results for review.
Roles: scheduler; admin review/release; practice owner/member read published results.
Gate: Complete plus legacy Monitoring alias; current installed tick still selects only legacy Monitoring, with correction proposed, not applied.
Checks: one run per org-month, repeated tick idempotent, no-data path, two synthetic months/spike, previous-run linkage, queue completion, review/publication gating and TEST outbound suppression.

## Action items
Track finding fixes with type, owner, due date, notes and open/in-progress/done states.
Roles: practice owner/member and assigned coder/admin permitted by can_manage_actions; sales not a reviewer.
Gate: authorized report/action access; historical report editing disabled; existing tenant checks.
Checks: create/edit/complete/reopen and reload; completion time behavior; cross-org/run/finding refusal; historical read-only; input validation and no patient details.

## Education log
Records provider, topic, session date and trainer using the existing provider-scoped session operation; supports later re-audit baseline selection.
Roles: own-practice owner/member, assigned coder/admin through authorized action work; no sales writes.
Gate: new education_log switch, default off and not enabled; preview Action tracker panel uses existing tables/RPC.
Checks: provider belongs to selected practice; save and reload; cross-tenant refusal; topic/date validation; historical report read-only; re-audit window follows stored sessions. Backend input/audit acceptance must precede enabling.

## 90-day re-audit
Starts focused Tier 2 reassessment from a completed Tier 2 baseline using claims in the 90 days after education (or baseline completion).
Roles: owner/admin start; assigned coder reviews; other users read authorized published results.
Gate: reaudit feature, Essentials one per 90 days; Complete one extra per quarter; Free none. TEST organizations currently bypass plan-limit trigger, so entitlement acceptance needs a rollback-only non-TEST fixture, never a real practice.
Checks: exact window boundaries, eligible/no-claim cases, baseline linkage, focused sampling, limits/concurrency, notes/QA flow, immutable baseline comparison and masked output.

## Report history
Lists published versions/change notes; older versions remain read-only and do not reactivate withdrawn reports.
Roles: authorized report viewers; Free versions remain trimmed; coder staff paths remain allowlisted.
Gate: report_history currently on; separate version-history authorization/publication checks.
Checks: current/previous payloads, withdrawals and correction state, version ordering, Free redaction, no current action writes or downloads from older versions where disallowed, per-view audit logging.

## Feedback
Saves product feedback to Help & support; excludes patient details.
Roles: signed-in authorized practice users; admin processes support; coder access remains restricted by staff route rules.
Gate: feedback currently on; verified session and server tenant/rate checks.
Checks: blank/oversized rejection, safe rendering, one submission and persisted ticket readback, tenant isolation; switch off blocks submission without sending mail.

## Recovery Autopilot — keep off
Links an appeal to matching later own-practice 835 evidence; won is not recovered until payment is proved.
Roles: assigned coder/admin only for Appeals.
Gate: recovery_autopilot absent/off; UI uses selected practice, not staff home practice.
Before enabling: approved linkage SQL, synthetic full/partial payment and replay tests, tenant isolation, superseded exclusion, immutable history, permission and audit-log acceptance.

## Plans and billing — keep billing off
Existing server plan entitlements/admin-set plans remain intact; checkout, invoices and customer portal are unavailable.
Roles: admin manages entitlements; practice owner would manage future billing.
Gate: billing false, rollout zero; no payment connection activated.
Before enabling: connect Stripe by approval, verify signed/idempotent events, plan/downgrade/seat/limit behavior, refunds/tax/legal terms and TEST billing acceptance; never store card data. Turning off existing plan checks would widen access and is not part of this task.

## API keys and enterprise — keep off
Proposed scoped, expiring organization keys and published-summary-only group/partner views; no patient-level delegated access.
Roles: authorized admin/group/partner manager; exact child-practice memberships; key creation requires fresh two-step verification.
Gate: ENTERPRISE_AVAILABLE false, server quarantine, database execution/table grants revoked; no accounts or keys currently stored.
Before enabling: reviewed grants/role isolation, signed-key and exact-route tests, expiry/revoke/rate limits, summary-only PDFs, SAML provider provenance, DNS-safe webhooks/domain verification and synthetic multi-practice acceptance. Disabled pages/branding must make no enterprise requests.

## Status page — keep off
Public safe component health and incident summaries, without private operations data.
Roles: anonymous viewers when enabled; admin manages incidents.
Gate: status_page false, rollout zero; disabled endpoint returns comingSoon without health reads.
Before enabling: synthetic outage/resolution tests, redaction, failure handling, approved polling/incident process and hosted verification; no private IDs, contacts or raw error text.
