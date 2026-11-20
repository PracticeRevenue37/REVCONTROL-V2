# Publish readiness — 20 November 2026, 16:56 UTC request

No SQL applied, database fixtures created, email sent, AI call made or publication performed. Uploads read OFF before and after work. Saved ledger v2 and monitoring SQL remain byte-unchanged proposals.

## Live catalog and publish-before-SQL behavior

| Dependency | Current evidence | Publishing before it is applied |
|---|---|---|
| Ledger v2 status/statistics/reconciliation/limits/sync | Old `_recovery_stats` and sync hashes match proposal baseline; Summit 817 rows, $46,534.75, no superseded rows, 10 events; ledger/event fingerprints match | Existing ledger loads; 15 duplicates still count. No Superseded rows appear, no automated supersession. UI does not invent adjusted totals. Proposed active total $14,256.53 is not live. |
| Complete monitoring eligibility | Live tick hash 7000c5c144b4d751f50058f5fde64146 still legacy Monitoring only | Existing charts/alerts load; Complete practices get no new monthly runs through scheduler. SQL changes eligibility, not formulas. November dispatch already completed with one run: applying eligibility later does not rerun November automatically. Any catch-up needs separate reviewed approval. |
| Monitoring dispatcher/schedule | `monitoring_dispatch_due` installed, hash 9698e63d4017ba2217873aa52746f311. Active schedule IDs 1,2,3,4,5,7,8; obsolete ID6 absent | Prior removed-monthly-route warning is stale. Hourly code calls installed idempotent dispatcher. Schedule metadata lacks target paths (unmanaged), so exact current rcm-hourly target cannot be certified from safe listing. No schedule mutation. |
| Elevated grants/defaults | 113 public tables /445 direct grants, authenticated only; 113 effective role/table pairs. postgres defaults grant authenticated elevated rights; supabase_admin defaults grant anon/authenticated | No client functionality needs these rights. Without revoke, exposure and future-table recurrence remain; publishing cannot remove database grants. Final guarded fix/undo include both creator defaults, not applied. |
| Appeals performance | Optimization proposal unapplied; reviewer-only access installed | Workbench retains existing timeout risk; query optimization is not needed for new route permissions. Do not interpret an error as an empty queue. |
| Frozen appendices/server PDF | report_pdf_bundle absent; server_report_pdf absent/OFF | Tier 1/Tier 2 keep existing browser print/PDF flow. Frozen appendix evidence is not created. Fixed server handler: compatibility code ONLY for PGRST202 naming missing report_pdf_bundle; permission, timeout, missing dependency and empty version cannot fallback. |
| Full contract export | contract_export_dashboard absent, caller still contract_dashboard | Complete returned findings export. Capped/mismatched counts return EXPORT_INCOMPLETE (409), no partial download. SQL alone is insufficient: later caller switch plus acceptance required. |
| Financial preservation/archival/retention | archive_uploaded_file absent; safe_file_archival absent/OFF; maintenance holds | File archival stays unavailable; retention/deletion completion remains held rather than destroying data through preview maintenance. Existing financial FK cascade risks remain in database; no deletion exercise performed. |
| Reviewed upload opening | admin_set_setting_reviewed absent | Advanced settings fails closed on opening uploads. Emergency closing retains existing path. Do not enable uploads via another writer. |
| Automatic signout telemetry | Proposed record RPC absent, not called | Signout works; proposed extra record is not created. |
| Tier2 wake/reviewed feature saves | audit_wake_worker installed with pending-visit/10-minute wake; admin_save_feature_flag_reviewed installed | Not unapplied dependencies; do not reapply stale proposals. |
| Locality/OCR/extra setup | Saved proposals, not wired as new live implementations | No new locality pricing, OCR service, contract recovery statements or acceptance records appear from publish. Existing contracts/engine paths unchanged. |

## Privilege dependency audit

Inspected all 58 installed public SECURITY INVOKER functions; authenticated can execute 32. No invoker maintenance/DDL/dynamic SQL/role switching/explicit lock path requiring TRUNCATE/TRIGGER/REFERENCES/MAINTAIN found. Reviewed app client calls and generic RPC forwarding. Definer engine/delete routines truncate temporary worktables; LEIE locks use owner/service authority retained by proposal. Existing triggers/foreign keys continue firing/checking without creation grants. LOCK TABLE can also be authorized by retained UPDATE/DELETE; this revoke is not a universal lock prohibition. No role membership inheritance or elevated object ownership found for anon/authenticated/sandbox_exec. Static/catalog verification is not actual revoke/role acceptance.

## Code change and verification

Only readiness runtime fix: tightened report-pdf.server.ts bundle error classification; five new concrete regressions cover denial, timeout, missing dependency, empty version and exact missing endpoint. Focused 34 passed. After rollback full offline: 1,276 Vitest +6 Bun +13 Python =1,295 passed,19 skipped,0 failures. Preview build OK. No genuine hosted role/session/PDF or sender acceptance executed.

## Interleaved landing rollback

User explicitly requested removal of uploaded landing polish. Restored public files from d5db79f4's parent, preserving later Legal contact pin and other email/security/PDF changes; removed only new polish stylesheet and currency-input helper/test. Earlier calculator-only theme fix and UI Pack changes remain. Browser: home/calculator and five public pages at390/1024/1440; calculator120000 ->86400–129600 and240000 ->172800–259200. First networkidle wait timed out on login; rerun with DOM-ready navigation passed. Screenshots inspected. Prior design limitations (hero height/animation/timeline) intentionally restored, not redesigned. No broad site-accessibility certification claimed.
