# Fiza 13 Nov 2026 08:39 UTC — read-only review pack (nothing applied)

No database, schedule, flag, code or publication changes. SQL lives in the files referenced below (unchanged from 12 Nov).

## 1. Cron (item 34)
- SQL: ../2026-11-12-ledger-monthly/cron.proposed.sql ; undo: cron.undo.sql ; code: cron-code.proposed.txt
- Live today: monitoring_dispatch_months and monitoring_dispatch_due() do not exist; /api/public/jobs/monitoring-monthly.ts still exists.
- Order: apply SQL -> publish hourly hook -> confirm one dispatch month row -> delete the old managed schedule (supabase--delete_http_schedule) and the old route in the same release. Never both paths active.

## 2. Idle timeout (item 44 step 2)
- SQL: ../2026-11-12-security-plans/idle.proposed.sql ; undo: idle.undo.sql
- Live security_session_valid md5 at 13 Nov: acc9c906f84260e7a6c2483d283be22f; recapture before applying. current_app_role() exists.
- If owner-MFA is also approved, compose both clauses into one function; never apply one over the other.
- Reporter: one small hook in the portal/admin layouts; trusted click/tap/key/input or user-initiated navigation only (event.isTrusted); no timers, polling, mouse move, visibility or token refresh; client skips calls within 60 s (shared via localStorage across tabs); server 60 s guard is authoritative; on 42501 sign out with "Please sign in again."

## 3. Ledger (item 8)
- Writer: ../2026-11-12-ledger-monthly/step-2-writer.proposed.sql (undo step-2-writer.undo.sql)
- Reset: step-2-reset.proposed.sql (ends ROLLBACK, BLOCKED) ; undo step-2-reset.undo.sql
- Changes: Summit TEST ledger only. 817 rows -> candidate 802 (799 line-backed + 1 aged_ar + 2 NCCI from published run 0f97dcc0); not verified. Removes 15 repeated non-line rows (5 aged_ar, 10 NCCI). Totals must be read after rebuild; not forced.
- Same: audit math, engines, findings, reports, 8af1b3f4, other orgs (0 ledger rows), audit history.
- Blockers: delete guards/FKs, worked/recovered state preservation, latest-source projection (permission 42501).

## 4. Partial status (item 22)
- Today any engine failure sets audit_runs.status='failed' (audit_close_failed_engine) with totals.failed_check; no report is produced.
- Option A (no SQL): show "Partial — N of 13 checks finished; <check> failed" on failed runs where other engine_jobs are done. Display only.
- Option B (SQL): let the run finish with a failed check and publish a partial report. Changes audit pipeline/finalize logic and run_status — conflicts with the locked audit SQL rule. Not recommended.

## 5. Retention proof (item 7)
- Today: daily job calls retention_due(); purge() is held and only writes audit_log 'retention_held_financial_review' per due org. With 0 due orgs it writes nothing, so a run is not provable.
- Proposal (code only, no SQL): daily job always writes one audit_log row action 'retention_dry_run' (org = system org, entity 'retention', no PHI) with counts due/held/purged=0. Proof = one row per day.
- Synthetic: in the separate test project only (never live), a TEST practice backdated past retention.prospect_days (90) must appear in retention_due and get a held row; a recent TEST practice must not. Live real data untouched.
