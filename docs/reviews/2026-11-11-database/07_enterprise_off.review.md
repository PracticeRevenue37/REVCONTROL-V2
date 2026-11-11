# Enterprise — fail-off proposal

Current `feature_flags` has no Enterprise flag. Thus “keep it OFF” cannot be truthfully confirmed from a switch today. Handler `src/backend/fns/enterprise.server.ts` has validated actions and safe error stages; old errors are not automatically evidence that today's handler still fails.

Retained `server_errors` since Nov 5: 72 `enterprise/HTTP_400`, four `Error` at `/api/public/fn/enterprise`, one `enterprise/response/HTTP_500`, plus brand RPC errors. The original request bodies are not retained; do not guess or expose them.

After approval: add an Enterprise service kill-switch default false through the existing admin flag writer and hash-chain log, preserve existing flags, and check it at server service/RPC/API/webhook boundaries without changing memberships/RLS. Suppress optional brand calls while OFF; keep unbranded report/email rendering functional. Do not disable unrelated report/email features. New authenticated group tests prove permitted summary access and cross-group denial before any opt-in.

Complete flag SQL/undo waits inventory of every direct Enterprise RPC and shared branding dependency plus the reviewed admin-change writer (currently held). No partial UI-only switch will be claimed to protect direct access. No switch or service was changed.
