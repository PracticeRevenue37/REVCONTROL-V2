# Zero-error readiness for new test accounts

## Live errors, last 72h (server_errors; nothing applied)
- 1,814 × parse-file HTTP_429: old upload polling loop hit the rate limit. Fixed in preview, live copy still old → **Publish**.
- 81 × parse-file HTTP_409: retries running into duplicate-key conflicts (payer case, CLM01 versions, 835 reversals). Last one 12:27 today. Fixed in preview (f422d456/22e17170/0182) → **Publish**, then retry once.
- 58 × parse-file HTTP_500: Excel sheet path casing / claim-level files (f13cfb55, 8fce5ab0) → **Publish**.
- 3 × upload_checklist, 3 × QA RPCs (qa_coder_queue/personal_metrics/agreement_stats) RPC_UNCODED: cause not confirmed → first build step is to replay them with a synthetic admin.
- 1 × register_file 42703 (14:18 Nov 30): the deleted_at bug, repaired by 0177. No repeat since.
- 2 × manage-users HTTP_400, 1 × admin_set_recovery_limits P0001, 1 × log_event P0001: validation refusals, expected.

## Breaks (fix first)
1. Live app is behind preview: everything above. Fix: Publish. SQL: no (0176–0182 already applied).
2. Code vs database drift: not yet confirmed. Fix: a script lists every `.rpc()`/`.from().select()` call, checks it against pg_proc args, columns and grants, and the result goes in the build report. SQL: only if it finds drift.
3. QA RPC_UNCODED and upload_checklist: reproduce, fix the cause, add a test. SQL: probably (function fix).

## Wrong result
4. Test-org NPI/Tax ID: `update_practice_profile` only checks the format (10 digits, last-4). The rejection likely comes from the NPPES registry lookup (run-audit.server.ts) or the UI. Fix: when `organizations.is_test` is set, accept NPIs that pass the check digit (`validNpi`) and Tax IDs that start with 00/99, and mark NPPES as "not checked (test)". Real orgs are unchanged. SQL: yes if the database check also needs to know about is_test.
5. Payers come from files automatically: the parser doesn't read N1*PR/REF*2U/CLP06 or NM1*PR/SBR09 into a payer identity yet (it only has spreadsheet `financial class`). Fix: pull payer name, ID and class from both X12 files and spreadsheets. Match on payer ID first, then known name variants (the existing alias list). Auto-confirm on an exact ID match or a single alias match; anything else goes to a "Please confirm" list. SQL: yes (payer_id/financial_class columns plus the confirm logic in register/writer functions).
6. Walk-through risks still to check end to end with a synthetic account: MFA first enrollment, invite expiry, BAA first/last name, the 16-question questionnaire (10 base + 6 new; confirm the count in the database), held-reason release, signed-in PDF download, appeal edit save, support reminder email, and cross-org access (role_isolation_matrix.sql on a disposable DB). Fix: any failures found. SQL: only per failure.

## Cosmetic
7. Upload rows show the 429 message correctly only after Publish. Templates and other UI items wait on Publish too.

## New feature
8. Detected-payers table (payer ID, class, claims, charges, paid) on the Upload Center, from existing claim/remit rows. SQL: one read-only RPC scoped by org.
9. "Add all detected providers" button: adds unmatched rendering NPIs only when clicked, never on its own, and keeps the unknown-provider finding. SQL: no (reuses the provider insert path).

## Build order
Publish → item 2 → item 3 → item 4 → items 5 and 8 → item 9 → item 6. All SQL shown in one block, backup/go before applying. Uploads stay OFF, audit math and Summit golden unchanged.
