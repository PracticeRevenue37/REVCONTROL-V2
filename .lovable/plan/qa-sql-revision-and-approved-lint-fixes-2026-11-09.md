# QA SQL revision and approved lint fixes

## Scope

Prepare reviewable SQL and rollback material; fix only the approved high-priority lint items. Do not apply SQL, activate prompts or switches, reload OIG, change audit math/13 checks/existing RLS, or publish. Real uploads were read OFF.

## SQL and rollback

- Save the four current database function definitions and the two relevant AI settings (`ai.model_retirements`, `ai.gateway_models`) in `docs/rollback/2026-11-09_qa_followup_rollback.sql`. Both settings are currently absent; the rollback must preserve that absence. Capture existing function privileges too.
- Replace the definition-patching block in `docs/QA_FOLLOWUP_PROPOSED.sql` with a complete `CREATE OR REPLACE FUNCTION admin_alerts_for_job`, preserving every existing alert branch.
- Compare the deduplicated proposed LEIE list with the current active row count under the same activation lock. Accept exactly 90%; refuse below 90% and preserve the active list.
- Add a narrowly scoped, hash-chain-logged admin override requiring fresh step-up and a reason. Bind approval to the exact staged run/list and current active version/count; changed data invalidates approval. Propose the smallest durable approval storage with explicit grants, deny-by-default new policies and isolation-matrix coverage; do not alter existing policies.
- Ensure refusal alerts persist through the existing worker failure path: an exception rolls back an alert written inside its transaction. Show the necessary worker/alert changes alongside the SQL rather than claim the database exception itself delivers an alert.
- Confirm browser callers: current source search finds only the generated type declaration, not an invocation. Add a regression protecting this boundary.
- Show the complete revised SQL, touched objects and rollback limitations; wait for **SQL go** before any database application. No migration or placeholder migration will be created yet.

**Backup limitation:** The platform's daily backup inventory cannot be read by the available tools. Before application, the user must open **More → Database → Manage → Backups** and supply the newest UTC timestamp. No backup existence or recency will be assumed.

**Scope correction:** The proposal also creates `summary_prompt_tests`, new admin-approval storage if needed, and an audit entry; it is not functions-only. Restoring the four functions and settings does not remove later test/approval rows or reverse the append-only audit log. The final review will state these limits explicitly.

## Lint changes

- MFA reset: retain cleanup on success/failure without throwing from `finally` and masking the original failure. Test reset failure, cleanup failure and session termination behavior.
- Product administration route: use a named React component for `useAuth`; keep the same admin gate and metadata.
- Both start-audit sources and BAA redirect: replace effectful ternaries with explicit branches. All three currently contain real function calls; none is a missing call. Keep background handoff, waiting and callback/navigation behavior.
- Review and explain the seven control-regex cases individually: connector prefix/name controls, Gmail header injection, chart TXT controls, binary magic detection, upload text controls and ZIP path NUL rejection. Keep correct security checks; rewrite equivalent checks only if necessary without weakening them or disabling lint rules.
- Explicitly align ESLint's Prettier options with `.prettierrc`. Recheck actual remaining format violations; do not promise configuration alignment fixes unformatted managed/generated files, and do not rewrite them or disable rules.
- Leave the 127 explicit-any items and unrelated lower-priority errors unchanged.

## Tests and delivery

- Run focused synthetic tests after each logical fix, including cleanup failures, branch behavior, control-character/header/path rejection and lint-config agreement.
- Add disposable SQL assertions for 90% acceptance, below-90% refusal, unauthorized/expired/stale approval, unchanged active list, and alert ownership. Run only if an isolated disposable target is available; never substitute the shared backend.
- Run the full existing safe local suites and full lint under 120 seconds; report exact counts and remaining errors. Check preview diagnostics and relevant synthetic UI flow without real-data writes.
- Update `roadmap.md`, the project record and the QA report with completed work and explicit blockers. No unrelated formatting, feature work or publication.
