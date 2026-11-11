# Five approved migrations — preflight result

## Latest: split-check authorization, 12:46 UTC

Fiza's uploaded instruction supersedes the genuine-preview acceptance requirement: agent runs database checks using synthetic user claims in rolled-back transactions; Fiza runs screen checks afterwards. No further preview login was attempted.

Real uploads were confirmed OFF. The first before-count query began a transaction, set transaction-local request.jwt.claims for Summit's existing synthetic practice owner, and called data_quality_report. The database read connection refused the call with SQLSTATE 42501, `permission denied for function data_quality_report`, before any baseline was returned. Claims do not change the database connection's execution grants. No test rows were inserted. No grants were widened to bypass the restriction.

Stopped before 0141; all five migrations remain unapplied and no undo was needed. BAA repair, provider call, app changes and downstream checks were not run. The migration-history inspection also returned `migration tree exceeds inspection limits`; it did not modify history.

Full suites rerun at 12:48 UTC: Vitest 857 passed / 4 skipped; Bun 6 passed / 5 skipped; combined **863 passed, 9 skipped, 0 failed**. These are code tests, not substitutes for the blocked database acceptance. Nothing published.

Resume requires a supported transactional database connection permitted to execute the existing functions under the approved synthetic-user claims, without changing production execution grants merely for testing.

## Authorization

Fiza approved an exception to disposable Docker testing for these five migrations only on the current synthetic-data database, in this order:

1. 0141: Appeals and data-quality performance.
2. 0144: Enterprise quarantine, with app calls stopped.
3. 0140: One report-view receipt per visit.
4. 0139: Signed BAA copy, with email failure skipped and audited rather than raised; repair the existing test BAA without email replay.
5. Tier 1 usage: nullable run_id with ON DELETE SET NULL, integer prompt_version, then usage writing and measured dashboard cost.

User-confirmed backup: `rcm-audit_261111.backup`, completed 11 November 2026 at 11:07 UTC in private storage. This task did not independently download or inspect the backup.

## Stop before the first migration

Rechecked at 12:37:39 UTC on 11 November 2026 after Fiza repeated the five-migration authorization; the same access prerequisite still fails. The earlier check was at 12:26:04 UTC.

- Read-only database checks confirmed `uploads.accept_real = false`.
- The injected browser session has no `session_id` claim. No token or personal session contents were logged.
- Restoring that session and opening `/admin/settings` in the genuine preview, without interception, ended at `/login?next=%2Fadmin%2Fsettings`.
- The fresh 12:37:39 UTC browser check and screenshot again confirmed that redirect and the visible login form. Real uploads were again confirmed OFF by a read-only query.
- The login form was visible; the admin settings heading was absent. The screenshot confirmed the login state.
- Existing `authenticatedSecurity()` requires both a valid database session and a string `session_id`; the standing preview-session limitation documents the same restriction.

The browser's first navigation waited for network idle and timed out. Repeating with document-ready navigation completed and confirmed the login redirect. This timeout is not a database migration failure.

Docker absence is **not** the blocker: the approved exception is accepted. The blocker is that required genuine authenticated acceptance cannot be exercised using the available session. Synthetic interception would not prove database behavior, and injecting claims or bypassing authentication would invalidate the checks.

## Migration and acceptance report

| Approved item | Applied/time | Acceptance result | Undo |
| --- | --- | --- | --- |
| 0141 | Not applied | Summit function timing and before/after count comparison not run | None |
| 0144 + app | Not applied | Real report/PDF/email and non-Enterprise request checks not run | None |
| 0140 | Not applied | Two opens/one visit and new-visit receipt checks not run | None |
| Revised 0139 | Not applied | Genuine synthetic-practice signing and existing BAA repair not run | None |
| Revised Tier 1 table + writing | Not applied | Synthetic provider call, usage readback and dashboard cost not run | None |

Current definitions/grants for `appeal_workbench` and `data_quality_report` were inspected read-only. No object was replaced, so no migration-specific rollback was needed or exercised. A full exact undo capture, including `data_quality_issues`, is still required immediately before any application.

## Tests and files

- Genuine browser preflight: completed; authenticated access prerequisite failed.
- Full automated test suite: not run; the requested after-all-five checkpoint was not reached. Pass/fail/skip totals for this task are unavailable, not inherited from an earlier turn.
- Application files changed: none.
- Task records changed: `roadmap.md` and this report.
- Database writes, schema changes, emails, storage writes, AI calls and audit reruns: none.
- Nothing published. Existing audit calculations, golden data, RLS and settings remain unchanged.

## Resume requirement

A supported genuine admin/practice-session acceptance path is required before starting the sequence, or Fiza must explicitly approve a different acceptance mechanism. Do not treat mock responses, role impersonation, or a service credential as proof that normal admin/practice flows work. No credentials were requested and no security changes were made.