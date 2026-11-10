# QA follow-up SQL and high-priority lint review — 9 Nov 2026

## Result

Preview code only. No database writes, migrations, switches, prompt activation, AI calls, OIG retry or publication. Locked engines, 13 checks, financial math, existing policies and Summit golden inputs unchanged.

## Final SQL (UNAPPLIED)

Full review text: `docs/QA_FOLLOWUP_PROPOSED.sql`.

- `admin_alerts_for_job` is a complete CREATE OR REPLACE; no pg_get_functiondef/replace patch. All existing branches retained; unknown model-date and small-LEIE-list branches added.
- Deduplicated incoming count is compared with current active rows under advisory + table locks. Exactly90% is accepted; below90% retains active and staged rows, commits LEIE_LIST_TOO_SMALL, and returns NULL (not success). Existing daily admin alerts enqueue one notice per kind/day; delivery itself is not certified.
- Admin override requires require_admin + security_require_step_up + nonblank1–140character reason. Five-minute approval binds full-row hashes/counts of staged and active lists and run ID; changed/expired approval refuses. No source identities are copied into approval/audit logs. Approval event is hash-chain logged. Approval SQL is available; no new admin UI implemented.
- Browser search confirms no invocation of ai_model_retirements; generated declaration is not a caller. Regression checks browser trees. Its service-role-only execute access remains.
- Worker handles NULL without success logging or deleting staged rows; held runs do not hit the generic two-hour timeout. Other failure paths unchanged. This worker change must be deployed with the SQL before a retry; otherwise old workers could misread NULL as success.

### Objects touched by proposal

New tables: summary_prompt_tests; leie_activation_approvals. Explicit grants then RLS/new admin-read policies; browser direct writes denied. Existing RLS untouched.
Functions replaced: qa_promotion_guard, ai_model_retirements, admin_alerts_for_job, leie_activate.
Functions added: leie_list_fingerprint, admin_approve_leie_activation.
One engine_settings retirement row; one hash-chain configuration audit event. Future approval/held reload writes occur only when those operations run. Existing active prompts unchanged.
This is NOT functions-only/no-data SQL: it also creates tables and writes configuration/audit. No migration number or empty placeholder created; schema/data portions must use their appropriate tools after SQL go, as one separately reviewed application sequence.

## Rollback and backup

`docs/rollback/2026-11-09_qa_followup_rollback.sql` retains the four current definitions, confirmed read-only15:57UTC and matched to applied sources, plus current privileges (postgres/service_role EXECUTE only). All engine_settings ai.% rows were absent at read time; rollback deletes only the retirement key added by this proposal, preserving future unrelated settings. Never execute automatically.
Rollback restores function behavior/settings, not new test/approval tables/rows. Append-only audit history must remain. Deploy compatible worker code together with rollback; later schema cleanup requires separate approval.
**Daily backup existence/latest timestamp UNVERIFIED:** no available tool reads inventory. User must open More → Database → Manage → Backups and provide the newest UTC snapshot timestamp before application. Snapshot/export does not include storage files.

## High-priority lint items

| Item                        | Action                                                                                                                                                                                                       | Evidence                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| MFA no-unsafe-finally       | Cleanup catches/records its own failure; throws only after finally. An original reset failure is no longer replaced by cleanup failure. Fail closed; no success/email/session completion on cleanup failure. | 13 MFA tests; new factor failure, cleanup error/rejection and combined failure cases. |
| Product rules-of-hooks      | Named AdminProduct component, same useAuth/admin gate and metadata.                                                                                                                                          | Full lint no longer reports hooks violation; synthetic UI remained unchanged.         |
| start-audit current source  | Explicit if/else waitUntil or await.                                                                                                                                                                         | Existing queue boundary tests pass.                                                   |
| start-audit retained source | Same explicit branch.                                                                                                                                                                                        | Reviewed handoff unchanged.                                                           |
| BAA redirect                | Explicit callback or navigate branch.                                                                                                                                                                        | No missing call: both paths already invoked functions.                                |

**None of the three unused expressions was a missing function call.** They were effectful conditional expressions rejected by the lint rule.

### Seven control-regex patterns — all correct; unchanged

| Location                                                                                                                                                                 | Purpose                                                | Review                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| connectors/types prefix                                                                                                                                                  | Reject ASCII0–31,DEL,backslash,percent in drop prefix. | Correct tenant/path defense; test every control and DEL.                                                 |
| connectors/types filename                                                                                                                                                | Same controls plus slash in member name.               | Correct; test every control and DEL.                                                                     |
| email-delivery Gmail header                                                                                                                                              | Reject CR,LF,NUL.                                      | Correct header-injection guard; three concrete rejection cases.                                          |
| file-security chart TXT                                                                                                                                                  | Reject0–8,11,12,14–31,DEL; preserve tab/LF/CR.         | Correct; exhaustive forbidden controls plus permitted whitespace test.                                   |
| file-security binary magic                                                                                                                                               | Match PK03/04 ZIP and7F ELF alongside MZ.              | These are binary signatures, not accidental text controls; actual bytes tested.                          |
| file-security ordinary text                                                                                                                                              | Reject0–8,11,12,14–31; preserve tab/LF/CR.             | Correct existing policy; exhaustive rejection/allowed whitespace tested. No new DEL rule silently added. |
| upload-archive path                                                                                                                                                      | Reject absolute/traversal/backslash/NUL.               | Correct; NUL ZIP tested plus existing traversal cases.                                                   |
| The7no-control-regex diagnostics remain because ESLint cannot distinguish intentional security signatures. No rule disabled, no equivalent workaround or weakened guard. |

## Formatting alignment and remaining lint

ESLint explicitly loads exact .prettierrc options; regression checks rule stays error. **This does not remove genuinely unformatted content.** Full lint31s FAIL:8775Prettier errors +150semantic errors,54warnings.150semantic =127explicit-any +7correct-control-regex +10irregular-whitespace +5useless-escape +1prefer-const. No changes to127any or unrelated low-priority issues.
Of8775format diagnostics,6149 are auto-generated types; workspace/skill and other managed sources account for more.507remain outside integration/workspace/agent sources, including existing unformatted function files. We did not rewrite generated/managed files or run a broad second formatting pass. Do not claim all8784original errors disappeared or lint is green.

## Tests

- Vitest657passed/4skipped; Bun6passed; Python6passed; Node bridge6passed = **675passed/4skipped/0failed**.
- Focused31passed (included above); seven security-pattern tests each exercise concrete byte/control values.
- Keyboard synthetic A/E/R reason/N:9/9width/theme combinations passed; screenshots inspected. Intercepted only, no authentic persistence/permissions claim.
- Preview buildOK. Full lintFAIL31s as above.
- Disposable runner stopped at missingDocker, no hosted fallback. `tests/sql/qa_followup_leie.sql` added: rollback-only exact90%,deduped89%,preserved active/staged,alert,admin/step-up/reason,expired/stale approval and audit assertions. Not executed; PL/pgSQL/RLS/golden acceptance unverified. Proposal must be explicitly applied in disposable target first; no live substitute.
- First mixed-runner attempt failed because Bun-only test was sent to Vitest; corrected Bun run6pass. First full run lint-config initialization exceeded5s; moved initialization to bounded30s beforeAll, strict assertion unchanged; full rerun passed. Initial wrong bridge test path corrected to existing check-safety.mjs,6pass.

## Changed files

src/backend/fns/{mfa,start-audit,refresh-reference}.server.ts; src/routes/admin.product.tsx; src/pages/portal/Baa.tsx; supabase-source/functions/start-audit/index.ts; eslint.config.js; tests/{mfa-admin-reset-access,leie-cleanup,qa-lint-config,qa-control-patterns}.test.ts; tests/sql/{role_isolation_matrix,qa_followup_leie}.sql; docs/QA_FOLLOWUP_PROPOSED.sql; docs/rollback/2026-11-09_qa_followup_rollback.sql; this review; docs/PROJECT_RECORD.md; roadmap.md; approved plan.
No new secrets. Root AGENTS already at budget; existing rules not shortened. New SQL design is proposed only, not installed architecture.

## Application blockers

Newest daily backupUTC evidence + SQL go + disposable SQL/RLS/golden pass. ManualOIGretry still requires separate approval after compatible code/SQL deployment and verification before3Dec07:00UTC. Lint remains failing; genuine admin/BAA journeys unverified. No publication.
