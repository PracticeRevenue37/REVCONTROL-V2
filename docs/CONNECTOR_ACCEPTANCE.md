# PRD 7.5 automatic feeds — partial implementation

## Existing vs missing

Existing: connections/sync_runs/connection_files, protected credential column, paid-plan connection access, test/listNewFiles/fetch contract, private bucket adapter, enrollment/FHIR stubs, practice/admin screens and upload-source display.

Missing: verified real SFTP transport, durable sync leases/queue, safe resume and quota reservation through the current upload batch pipeline, partner API contracts and genuine staging acceptance. Existing manual/nightly sync executes inline; it has not been replaced by a durable queue in this step. Existing register_connector_file remains unchanged and needs an approved additive replacement/wrapper for current limits/content hashes; the old routine is not claimed equivalent to current upload registration.

## Changes in this step

- src/backend/fns/connectors/types.ts: exact org path boundary, traversal/encoded/control-path rejection, exact child-path checks and shared 50 MiB cap.
- src/backend/fns/connectors/sources.server.ts: validate before storage access, check downloaded Blob size before allocating its byte buffer; explicitly describe the adapter as private bucket storage.
- tests/connectors-drop-safety.test.ts: six concrete tenant-path/size tests including no storage access on foreign paths and no byte-buffer allocation on oversized content.
- tools/sftp-bridge/{package.json,safety.mjs,server.mjs,check-safety.mjs,README.md}: separately hosted Node bridge prepared after approval to use existing hosting. No deployment or application integration yet; dependency pinned, not installed or interoperability-tested here.
- docs/PROJECT_RECORD.md, roadmap.md, this evidence document and archived approved plan.

No migration/SQL applied or created. No application UI, themes, global CSS, shared components, engines, dollar calculations, RLS or golden fixtures changed. No switches enabled; no publishing.

## Tests

Final full local suites: **598 Vitest + 6 Bun + 6 Python + 6 Node bridge tests = 616 passed; 9 skipped; 0 failed**. An initial Vitest run discovered the standalone Node test and failed with “No test suite found”; renamed its file to check-safety.mjs and reran all suites successfully. Preview compilation and bridge syntax: **OK**. The five Bun golden and four Vitest database cases are skipped and are not acceptance evidence. Real SFTP, durable queue, signed-in upload receipt, partner feeds and SQL isolation have **NOT RUN**.

## Transport evidence and decision needed

No verified workerd SFTP library was found. Cloudflare TCP support does not prove SSH client compatibility:

- https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/
- https://github.com/theophilusx/ssh2-sftp-client
- https://github.com/mscdex/ssh2/issues/1371
- https://github.com/mscdex/ssh2/issues/1494

Fiza approved preparation for existing server hosting. A standalone Node-capable SFTP bridge is now prepared to communicate over authenticated HTTPS; it is not deployed or wired into the application. This is not a claim that all direct Worker SFTP solutions are impossible. No vendor/service purchased. Root architecture note could not fit the AGENTS.md budget and was skipped without shortening existing rules.

Required before actual connection: approved bridge host/data agreement, verified separate staging app/backend pairing, secure SFTP account/private key entry, pinned host key and exact practice folder mapping. Credentials are never collected in chat. Until then retain “Received via drop folder” for legacy bucket receipts. Only verified real transport can produce “Received via SFTP.”

After transport approval, prepare full additive SQL and touched-object inventory for the durable worker/registration gates, then request backup and separate go before applying anything. Preserve existing RLS. If this cannot be done without changing a locked object, stop and report the conflict.

Staging acceptance must place a generator-produced synthetic 835 in the actual external SFTP folder, fetch/validate/register/parse it through the queue, read the receipt in Upload Center, replay without duplicate rows, and clean up only the test's own files/data. Do not use Summit or substitute a bucket upload for this check. Activation on staging requires separate explicit authorization; Main switches stay OFF.
