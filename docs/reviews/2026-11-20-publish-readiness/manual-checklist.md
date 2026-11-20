# Summit TEST manual post-publish checklist

Source/catalog-derived expectations, not hosted acceptance results. No publication requested or performed.

## Preparation

- Use separate normal browser sessions for owner, member, coder assigned to Summit TEST, sales assigned to Summit TEST, admin. Staff complete MFA; do not change roles, plan or assignments for this checklist without reviewed setup/cleanup.
- Use existing complete published Tier 1/Tier 2 runs, not scoring/held runs. Viewing/logging and downloads create normal audit records. Do not start a new audit, replace/delete inputs, modify Summit golden or publish a report.
- Keep uploads OFF and current feature flags unchanged. Quick Wins and Education are OFF; absent controls are expected. Enable only an approved TEST-scoped rollout later, never all real practices.
- Record role, URL, actual result, expected result, UTC time and PASS/FAIL/BLOCKED for each row. No PHI/screenshots/credentials in bug reports.

## Role boundaries

| Feature | Owner | Member | Assigned coder | Assigned sales | Admin |
|---|---|---|---|---|---|
| Appeals | Denied | Denied | /admin/appeals allowed | Denied | /admin/appeals allowed |
| Organizations | Denied | Denied | Denied incl direct RPC | /admin/orgs allowed | /admin/orgs allowed |
| Recovery | Own ledger | Own ledger | No staff Recovery page | Aggregate staff totals | Aggregate staff totals |
| Trends/monitoring alerts | Own published months, plan gate | Same | Authorized staff practice detail | Published-only authorized detail | Staff review, including held months |
| Contracts | Read/manage | Read/export; save refused | HTTP page/service denied; direct DB needs separate security review | Denied | Read/manage |
| Claim scrubber | Own practice | Own practice | Assigned practice | Denied | Authorized practice |
| Report/action/history/PDF | Own published reports | Own published reports | Allowlisted assigned staff report | No PHI report/history/download | Authorized reports |
| Feedback | Practice submission | Practice submission | No practice submission | No practice submission | Process support tickets |

Known discrepancy: contract_save live SQL still allows assigned coder after step-up, while app HTTP service excludes coder. Do not claim database-wide coder contract denial based on UI; fixing that access rule requires separate SQL proposal/go.

## Per-feature steps and expected results

1. **Appeals:** owner/member paste /app/appeals and /admin/appeals; expect dashboard/access refusal and no workbench data. Sales /admin/appeals refused. Coder/admin choose Summit TEST, load queue, open existing appeal; masked identities, recorded amount/status/history, no other-practice rows. If timeout occurs mark FAIL, not empty PASS. Avoid changing existing appeals.
2. **Organizations:** coder paste /admin/orgs and repeat existing Organizations list request in browser Network; both app/server refuse. An authenticated direct admin_org_list call must return42501. Admin/sales open /admin/orgs, search Summit, open detail; existing authorized list works. Practice accounts get no staff list. Unassigned sales must not gain private practice detail.
3. **Recovery:** owner/member open /app/recovery, inspect category/status filters and masked CSV; amounts match displayed existing data. Admin/sales /admin/recovery inspect aggregates; sales sees no patient detail. Coder staff page absent/denied. Before v2,817rows/$46,534.75 and zero Superseded; this is known uncorrected state, not v2 acceptance. After separately applied v2 at unchanged baseline,802active/$14,256.53,15history/$32,278.22;799line-backed,9not_pursued,10events unchanged. Worked rows stay active.
4. **Superseded history:** owner/member choose Superseded—history; before SQL empty is expected. After SQL open History on one archived row; full prior events retained, no Update/status/owner/notes control. Archived rows absent from active CSV/totals/denominators. Ordinary rows unchanged. Do not simulate this by editing statuses in browser.
5. **Trends:** /app/trends displays published points/months/recorded values; not missing data as zero. If plan is not Complete/legacy Monitoring, explicit unavailable message. Staff use permitted practice detail, not /app routes. Complete new-month automation remains BLOCKED until eligibility SQL and controlled monthly acceptance.
6. **Alerts:** /app/alerts shows own published-month alerts and supported metric/driver/action. On a dedicated disposable synthetic alert, acknowledge, reload, resolve/reopen and verify persistence after separately approved setup. Staff see only their role-authorized months; admin review may see held months. Existing Summit rows: read-only inspection. Operational Admin feed on /admin is admin-only; compare prior kinds and no empty success on failed read.
7. **Contracts:** authorized page /app/contracts or admin /admin/contracts; select Summit, inspect existing dates/rates/expected allowance/allowed/variance. Member save must refuse. Coder/sales HTTP service refused. Export after step-up; if capped beyond complete count, error409/no partial file expected. Manage/version save tests need disposable synthetic contract setup/cleanup; do not edit golden payer inputs. Contract Underpayment Recovery fee/statements are not implemented—BLOCKED, not PASS.
8. **Quick Wins:** OFF means no newly enabled Quick Wins; saved legacy payload may still contain a section. Later TEST-only acceptance uses a report with saved nonzero quick_wins: at most5, estimated labels, same headline, Free titles/count only, same print content. Missing section on zero/absent saved data is not failed role access.
9. **Claim scrubber:** /app/claims or assigned coder/admin /admin/claims loads only authorized drafts; sales refused. Without setup, inspect existing worklist. With approved disposable draft: incomplete coverage cannot be Ready at0; revise/recheck returns saved score/top3 reasons; mark submitted and reload. No audit input/finding/payment changes; current upload/BAA/plan guards retained.
10. **Action items:** current report Action tracker lists existing items. Approved disposable item: create, set in_progress/done, reload, reopen; owner/member/assigned reviewer/admin persist correctly. Sales no writes. Historical report disables edits. No clinical/patient text.
11. **Education log:** education_log absent/OFF means no panel. Later approved TEST rollout: Action tracker -> Education log -> Log session, select own provider, valid topic/date/trainer, save/reload. Unrelated provider rejected, sales no writes, historical report read-only. Session creation needs approved setup/cleanup; no entitlement proof from TEST bypass.
12. **Report history:** existing report History/version control loads published authorized versions; switch to previous version, see historical marker/read-only actions. Current version preserved. Withdrawn/held versions not exposed. Single version is valid empty history. Owner/member Free trimming retained; admin/assigned coder access controlled; sales PHI/history denied. Back returns current version without stale action edits.
13. **Feedback:** owner/member open feedback, check blank rejected; later disposable synthetic feedback with no patient data saves one Help & support ticket, refresh shows same ticket, admin can process, other practices cannot read. Staff practice submission refused. Do not create ticket now without approved fixture/cleanup.
14. **Booking:** owner/member current report Book a review call opens time/contact form (and configured external booking URL if present). Summit call_requests is currently allowlisted ON; submission should save once and show confirmation, one team email, no applicant mail/Zoho booking. HOWEVER current team destination is bare revlensucontrolbilling@gmail.com, not approved plus-address: DO NOT SUBMIT under current rules. Safe read-only form checks only; delivery BLOCKED until approved destination/setup. A plus-address contact field does not override fixed team recipient.
15. **Welcome emails:** publishing/sign-in generates no new welcome. Owner welcome requires new owner signup/profile plus verified email, then one eligible dispatch. New member/staff invitation is its own template, not owner welcome. Inspect admin template preview without sending. Actual signup/invite/dispatch needs approved plus-address accounts, setup/cleanup and recipient-safe reminder paths. Gmail remains fallback; Paubox key/verified inbox missing. Expect RevControl branding/info support, no PHI/dollars; hosted signup/reset sender separately unverified.
16. **Download PDF:** owner/member/admin/assigned coder with authorized published report open existing Tier1, Download PDF -> browser print/save while server_report_pdf OFF; repeat Tier2. Compare cover, scores, estimated dollars/annual vs sample, page structure; info@revcontrolai.com operational support. Existing signed legal evidence unchanged. Sales/unauthorized report denied. Cancel print is not saved-PDF PASS. If server path later enabled, exact missing bundle can use compatibility path; auth/step-up/version/log/dependency failures must not fallback. Snapshot/immutable appendix guarantee is not accepted until approved SQL/reader integration.

## Safety stop

Never use these steps to enable uploads, Autopilot, billing, enterprise/API or Status. No report publication, mass email retry, deletion or test-run cleanup is authorized by a read-only checklist. When a step needs new records, safe setup/cleanup SQL and Fiza's go are prerequisites.
