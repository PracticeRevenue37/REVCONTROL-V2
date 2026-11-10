# Automatic data feeds — PRD 7.5

## Scope and sequence

Reuse the existing connector framework rather than recreate it. Finish the shared safety/queue work first, implement real SFTP next, and leave unapproved clearinghouse/FHIR integrations explicitly pending. Manual uploads remain available.

Real uploads are currently OFF (read-only check). All new Product switches remain OFF; no publishing. Audit engine SQL, all 13 checks, audit math, existing RLS and Summit golden inputs stay untouched. Existing design/components/spacing/themes are preserved; no theme, global CSS or shared-component changes.

## 1. Framework and access

- Reuse `connections`, `sync_runs`, `connection_files`, upload source fields and paid-plan connections entitlement.
- Practice owners see their own connections; admins see all. Keep existing policies and credential-column restrictions unchanged. Inspect whether current RPCs adequately enforce tenant ownership, session checks and fresh admin confirmation before extending them.
- Add only the missing durable sync job/lease state needed for queued, one-file-at-a-time processing. Reuse the existing upload queue and registration pipeline; do not run parsing in Sync now requests or process all practices in one nightly request.
- Check feature switches and Plans & limits before scheduling, fetching and ingesting, not merely in menus. Default-OFF switches separately control SFTP and future partner feeds.
- Store credentials only in server secrets, referenced by an opaque connection ID. Never return secret values or references to the browser; diagnostics contain fixed codes/counts only.
- Deduplicate remote path/version and organization content hashes; resume incomplete batches without advancing past deferred files. Reject cross-practice paths, oversized/unsafe files and unauthorized destinations before storage or parsing. Disconnect stops pending work and future fetching but retains uploaded data and sync history.

**Database approval gate:** After implementation approval, prepare one complete numbered proposed migration covering only required additive queue/state/functions, explicit grants/policies for any new table and switch defaults. Show full SQL and touched objects, request a fresh backup confirmation for this change, then wait for separate “go” before applying anything. No existing RLS or engine functions will be edited. If enforcing the required behavior would require those changes, stop and explain the conflict.

## 2. Real SFTP first

- Use Fiza's **existing staging SFTP server**, with a separate folder and credentials per practice, host-key verification and bounded 835/837P retrieval.
- The current private `connector-drop` bucket is storage, not an SFTP server. Do not claim real SFTP acceptance by placing a file directly in that bucket.
- Verify a supported secure SFTP transport before choosing a library. If the app cannot safely connect directly, propose a minimal authenticated server-side SFTP bridge for approval; do not deploy a new paid service or assume its BAA exists.
- Nightly scheduling enqueues work; Sync now enqueues the same work and returns promptly. Each fetched file uses the existing BAA, upload limits, content validation, registration, parser and data-quality handling. It does not start an audit or publish a report.
- Show **“Received via SFTP”** only for a file actually retrieved through the verified SFTP transport; retain the honest drop-folder label for legacy bucket ingestion.

## 3. Clearinghouse and FHIR

- Reuse clearinghouse enrollment requests and resolve the vendor from server configuration `CLEARINGHOUSE_VENDOR`; show **“Pending enrollment”** until enrollment, credentials and the actual vendor ERA contract are verified. Do not invent Availity endpoints or treat credentials alone as completed enrollment.
- Prepare the scheduled 835 adapter through the same queue once the vendor contract is available. If unavailable, keep retrieval blocked and document exactly what is missing.
- Reuse registration requests for athenahealth, ModMed and eClinicalWorks. Persist request status and supported read-only SMART scopes; remain **“Pending partner approval”** with no token exchange, patient fetching or writes until the vendor registration contract and approval exist.

## 4. Existing screens to extend

- Practice Settings → Connections: status, last sync, safe error/remedy, queued Sync now and Disconnect; clearinghouse enrollment and FHIR registration requests.
- Admin Connections: all authorized connections, errors first, safe diagnostics and logged administrative actions.
- Upload Center: truthful source label and existing ingestion progress/results.
- Reuse existing components and layouts; check 390/1024/1440 widths and light/dark/system appearances without redesign.

## 5. Tests and acceptance

- Focused synthetic tests: interface contract, pending partner sources, foreign-folder refusal, bad host key, validation/BAA/limits, credentials absent, duplicate/replayed files, queue concurrency/timeout/retry, disconnect races, switch OFF and plan denial.
- Extend the disposable SQL isolation matrix for every added table/RPC; verify owner/admin access and denial for other practices, members, coders, sales and visitors, including credential projections.
- Full unit suites, parser/report regressions and compilation checks. Golden 130 lines/$861.02 and RLS checks run only on disposable CI, never the shared backend.
- Staging end-to-end acceptance: put one generator-produced synthetic 835 in the **actual SFTP test folder**, let the queued worker retrieve and parse it, and read it back in Upload Center as **“Received via SFTP.”** Replay it to prove no duplicate ingestion; clean up only the test's own records/files. No Summit uploads or engine changes.
- Report each result accurately and list every file/migration. Missing staging, CI access, credentials, bridge hosting or vendor approval is a blocker, not a pass. Do not activate Main switches or publish to make acceptance run; staging activation requires explicit authorization.

## Prerequisites / not included

Secure credential entry comes after plan approval and transport selection—never in chat. The staging deployment/database pairing and SFTP credentials/host fingerprint are not yet verified. Clearinghouse vendor enrollment/API access and FHIR partner approvals remain external prerequisites. No automatic audit starts, billing, new AI processing or redesign is included.
