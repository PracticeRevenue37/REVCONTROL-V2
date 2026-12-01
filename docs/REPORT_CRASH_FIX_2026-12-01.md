# Az Family Health report crash repair

## Root cause and reproduction
The organization is Test=true and Free. The owner RPC returns report_free_view, which deliberately removes severity/detail from findings after the first three. Summary still renders the first five with SeverityBadge. src/components/ui/Badge.tsx called severity.charAt on undefined. Browser reproduction using the actual saved Free payload produced TypeError: Cannot read properties of undefined (reading charAt). Admin receives the full payload and therefore did not reproduce the original opening crash. PDF conversion had the same unguarded cap(f.severity) in src/lib/report-to-rcm.ts.

Read-only run: df3382e9-ea31-48f6-8fc9-c39135b3c398, saved headline16301.38; earlier run15913.92. No saved payload, engine, RLS, claim version, payer classification, upload switch or DB row changed.

## Repair
Shared severity labels and PDF capitalization show Not available for missing severity without inventing severity. ReportView and buildRcmReport share safeReport, which defaults absent arrays/sections without undoing Free redaction. Missing specialty benchmarks and empty findings render safely. Root error boundary forwards scrubbed Error name/message/stack to console and existing telemetry with short ERR ID and Retry; synthetic Retry successfully restored the same own report. No Harborlight fallback is used. Sample link explicitly says View sample report.

Harborlight floor now62839=13512+30439+18888, shared throughout sample. Exact approach wording retained; Patient/CPT/Status headings and CPT/Status cells do not wrap. Denial labels are readable; CIGNA casing shared by report wording. Data reviewed reads saved snapshots/trends, never current patient rows.

## Uploaded additional requests: findings and blockers
No imported fee_schedules exist for Az and no fee_schedule upload is parsed. Existing engine tries uploaded rows before CMS, but date/setting/locality filters still need reviewed SQL. The137.61G0439 and135.6199214 amounts are from ref_mpfs version MPFS2026RVU26D national, locality00, nonfacility. This is NOT verified Arizona/Noridian locality data; no0-underpayment result is claimed.
Current read-only claims1147, lines2022, billed252315.00; saved trend payments102189.95. Denied claims139=110fully+29partially. Existing published payload lacks these count fields and Free trim omits trend totals. New display shows unavailable rather than reconstructing old reports from mutable data. To show every requested count, build_report_payload and report_free_view need approved snapshot SQL.
All unmatched remittance claims125/$26685 before overdue/rejection filtering (32Medicare,29Mercy,17BCBS,16Aetna,13Humana,11UHC,7Cigna). That is not the requested overdue34/$7290. Existing hygiene uses60days and a payer threshold. Required30day/Medicaid45day settings and rejection exclusion need reviewed SQL. No new audit, mutation or proposal SQL applied; no partially verified migration written. These engine requests are held for review/go and missing rate inputs.0186/eight prior requests remain held for Sir Tauseef.

## Verification
Full offline suite219files,1614passed,14skipped,0failed. Actual synthetic full and Free payloads source-controlled as regression fixtures. Both generate PDF bytes with existing renderer; source payloads remain unchanged.9synthetic browser cases: owner390/1024/1440 light/dark;admin1440;phoneerror/Retry;Harborlight floor/header. Preview buildOK. Synthetic auth/route interception was used because the app rejects minted Preview sessions; genuine hosted authorization/download and post-publish behavior were not verified. No external disclosure, SQL or publication. Publish this code to fix live rendering; publication does not rerun or correct engine totals.
