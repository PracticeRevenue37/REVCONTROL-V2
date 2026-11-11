# Five-migration execution — 11 November 2026

Backup: user-confirmed rcm-audit_261111.backup, completed 11 Nov 2026 11:07 UTC in private storage. Real uploads OFF at entry and final read. No publication.

## Outcome
Stopped at the first test failure, after undoing 0144. 0141 remains applied. 0140, revised 0139 and Tier 1 usage are not applied. No BAA repair, email, provider call or audit rerun occurred.

| Item | Recorded UTC / verified by UTC | Result |
|---|---|---|
|0141 speed |13:56:10.313 / 13:56:39.255473|Applied as drizzle 0138; source mirror0139. All three function definitions match approved draft byte-for-byte after catalog normalization. Original ACLs retained. Unrelated function, relation, policy, findings and report fingerprints unchanged.|
|0144 Enterprise |13:57:55.676 / 13:58:29.524825|Applied as drizzle0139; source mirror0140. Catalog checks passed: eight revoked entrypoints, five table SELECT revocations and null-brand function matched. Focused tests then failed.|
|0144 undo |13:58:57.494 / 14:00:04|Applied as drizzle0140; source mirror0141. Every captured Enterprise function definition, owner and ACL, plus table ACLs, exactly restored. All associated application/test edits reverted.|
|0140 report receipts|—|Not reached.|
|0139 BAA|—|Not reached; existing BAA repair deferred.|
|Tier1 usage + writer|—|Not reached.|

Times labelled recorded are migration-journal timestamps, not claimed transaction-completion timestamps. Verified-by times are successful post-transaction reads.

## Failure and tests
Enterprise focused tests:24 passed,10 failed. Failures were existing API/key-MFA tests expecting live Enterprise behavior while the approved quarantine returned503 before data reads; quarantine-specific tests passed. This is a test-expectation conflict, not proof of a report/email production failure. Per Fiza's first-failure instruction, no fix-and-continue: undo and stop.

After rollback full suites:863 Vitest passed/4 skipped +6 Bun passed/5 skipped =869 passed,9 skipped,0 failed. Database golden tests remain skipped (Docker unavailable). Preview build OK14:00:08UTC. No genuine screen acceptance claimed.

Final read14:00:27.854883UTC: uploadsOFF; findings4ee330928f089c669f00fe3152ccc262, reports2bb8d4ddca1a323fac5e8155b8b49600, existing policies4fdfc9605fc0d4a64da3898a3f899642, all functions outside0141 group4fa693a8b9ff40e4853516128dc84811 equal entry fingerprints.

## Screen checks for Fiza — only 0141 is installed
1. On preview, sign in with your normal account authorized for Summit. Open Summit Data quality from its audit/upload workspace.
2. Compare total/passed lines, score, issue counts and blocking reasons to your baseline screenshot. Counts must be identical; page must load without timeout.
3. Open Summit Appeals. Confirm the workbench loads without timeout and existing entries/estimates remain consistent.
4. Send any failure and the time/page. The saved exact0141 undo will restore all three functions and their grants.

No checks for receipts, BAA or Tier1 yet: their migrations are absent. Do not start/rerun an audit. Future0144 needs its pre-existing tests explicitly model the held/enabled modes before retry; no permission to continue is inferred.

## Files retained
- drizzle/migrations/0138_query_performance_0141.sql,0139_enterprise_quarantine_0144.sql,0140_undo_enterprise_quarantine_0144.sql and managed journal/types.
- supabase-source/migrations/0139_query_performance_0141.sql,0140_enterprise_quarantine_0144.sql,0141_undo_enterprise_quarantine_0144.sql (byte-exact mirrors, no gaps).
- docs/reviews/2026-11-11-application/:0141 before/after/exact undo;0144 before/after-undo/exact undo/rollback.
- roadmap.md and this report. No net application change.
