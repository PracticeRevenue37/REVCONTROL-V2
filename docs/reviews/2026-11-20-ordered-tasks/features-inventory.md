# Task 8 — extra-feature inventory, read-only

All requested extras below are listed without silently declaring a missing switch OFF. `feature_enabled` defaults OFF for absent keys except history/status/release_notes/feedback; many older features are controlled by plan/RLS rather than a dedicated switch. Data counts prove rows exist, not that a user completed a workflow. Roles below are source/intended gates, not a fresh seven-role acceptance result. Direct Appeals practice DB access remains an explicitly unresolved gap until task1 SQL applies.

| Feature | Does / roles | Switch or actual gate | Data evidence | Since 1 Nov error evidence |
|---|---|---|---|---|
| Trends | Monthly measures; entitled practice and assigned staff | Complete plan; no independent OFF switch verified | 45 monthly_metrics | Dedicated error mapping unavailable |
| Alerts | Published-month rule notices; practice/assigned staff, admin review | Plan + publication/RLS | 0 monitoring_alerts now; historical use unknown | Dedicated mapping unavailable |
| Recovery | Work published recovery candidates; entitled practice/assigned coder/admin | Plan/RLS; no separate kill-switch verified | 817 ledger rows,10 events | Dedicated error totals unavailable |
| Recovery Autopilot | Start eligible recovery work under limits; authorized staff/entitled practice | Runtime switch/actual dispatcher state not established | Events alone do not prove Autopilot use | Cannot attribute safely |
| Appeals | Templates/status/deadlines; coder/admin in preview, old live DB still permits practice | Plan + pending staff SQL; no dedicated switch | 3 appeals | appeal_workbench20 ×57014; appeals service10 ×HTTP_400 observed |
| Payer contracts | Effective-dated allowance versions; owners/assigned staff per plan | Plan/RLS; no independent switch verified | 0 payer_contracts | view_contract_variance94 logged events; event names alone are not errors |
| Contract Underpayment Recovery | Contract trace/variance; same practice/staff gates | contracts entitlement; new contract path unused | 13,720 calculation rows; no contract versions | Separate error count not established |
| Quick Wins | Recorded prioritized quick fixes; report viewers | quick_wins OFF,0% | Saved payload history not exhaustively searched | Dedicated mapping unavailable |
| Claim scrubber | Separate pre-submission risk drafts; entitled practice/staff | plan_allows('claim_scrubber')/RLS | 0 scrub_claims | view_scrub_worklist117 logged events; error classification incomplete |
| Monthly monitoring | Previous-month queued audit/metrics; Complete practices/staff | Complete entitlement; scheduler installation recorded | 45 metrics; scheduler run is not report publication | Dedicated mapping unavailable |
| Audit Guide chat | General assistance; authorized practice and staff | AI endpoint/session/usage gates; no independent OFF switch verified | 6 assistant_usage rows; session-only chats not inventoried | Dedicated assistant errors not established |
| Action items | Assigned fixes/status; own-practice/assigned staff | Existing RPC/RLS | 0 action_items now | Dedicated mapping unavailable |
| Education log | Training sessions; practice/assigned staff | Existing RPC/RLS | 0 education_sessions now | Dedicated mapping unavailable |
| 90-day re-audit | Baseline-linked reassessment/comparison; entitled owner + staff | Plan/allowance | Run-kind history not exhaustively classified | Dedicated mapping unavailable |
| Plans/billing | Feature/seat/upload entitlements; practice owners/admin | Plan enforcement ON; billing OFF,0% | Organizations have plans; no billing completion proven | Billing service errors not established |
| API keys/enterprise | Delegated published aggregates; enterprise members/admin | SSO-only/outbound fails OFF; key/scopes server checks | 0 enterprise_accounts | Dedicated mapping unavailable |
| Report history | Earlier published versions; authorized report viewers | report_history ON,100%; PHI/publication gate | Published records exist; history view use not proven | Dedicated mapping unavailable |
| Feedback | Feedback submission; authorized users/admin review | feedback ON,100% | Exact feedback use not queried | Dedicated mapping unavailable |
| Status page | Public incidents/admin posting | status_page OFF,0% | 0 status_incidents now | Dedicated mapping unavailable |

This is a qualified inventory, not an exhaustive clean-bill report: missing per-feature attribution/unused-empty histories are UNKNOWN, never “0 errors” or “never used.” No feature was added/enabled, no database changed, no test data created. Further database work stopped because isolated acceptance prerequisites are unavailable.