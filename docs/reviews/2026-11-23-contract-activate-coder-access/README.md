# Contract activation coder guard — proposal only

Prepared at Fiza's request on 23 November 2026. Neither SQL file has been applied. Do not place this proposal in an applied migration folder.

## Scope and checked paths

- Rule: only practice owners and admins may activate contract drafts, still subject to existing practice/session/MFA access and fresh step-up.
- Fresh live baseline: `65d9e0451462aab02d60b6f72d1233aa`. Expected proposed definition: `75b6d9cc3ed6eb2c4aeec785f9d9570b`.
- Only change: remove coder from contract_activate's role list. Function privileges, RLS, locking/versioning elsewhere, calculations and contract data are unchanged.
- Existing shared contract UI invokes contract_activate through the step-up RPC helper. The staff parent route and service guard already block coder access to contracts. The inner staff page/shared management predicate still includes coder; no UI change is authorized by this proposal.
- This closes the remaining direct-RPC activation path for assigned coders. The existing contract_save guard remains independently installed at `3b7730b30b8d697d242fd49a1f1a4d60`.
- No other application activation callers found in the source sweep; scheduler service list does not contain contracts. Existing authenticated contract-table policies permit reads only.

## Applying after a separate go

1. Confirm uploads remain OFF and a current backup/export is completed; the previously supplied export email is not proof of restoration or an automatic-backup timestamp.
2. Apply fix.sql verbatim once through the migration tool. Its first check refuses a changed baseline, and its postcheck rolls back a mismatched result.
3. Independently read pg_get_functiondef MD5 to confirm `75b6d9cc3ed6eb2c4aeec785f9d9570b`.
4. Preserve the applied migration and mirror with identical filenames/bytes.
5. Real role-session acceptance requires isolated synthetic fixtures and approved setup/cleanup; do not activate a live draft merely to test the guard.

## Undo

undo.sql restores the exact captured definition only if the proposed hash is still installed, then checks the original hash. It reopens assigned-coder activation and therefore requires separate approval. Neither applying nor undoing this definition changes existing active/draft records or reverses prior activations.

## Verification limits

Targeted run: 102 passed, zero failed across contract-activate-proposal, contract-save-proposal, contracts, coder-workspace-access and service-access tests; seven new activation tests. Full suite not run. Preview build OK.

Offline regressions cover five role eligibilities, exact one-role-only change, preserved practice/step-up/log checks, and paired definition hashes. No SQL was executed from these files, no live draft activated, and no genuine role-session or isolated database execution acceptance is claimed. No emails, keys, settings, audit math, sample data or publication changes.