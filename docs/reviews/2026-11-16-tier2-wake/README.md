# Tier 2 worker wake proposal — 16 November 2026

Proposal only; neither SQL file has been applied.

## Change

`fix.sql` adds one wake condition: a Tier 2 run is running with a pending visit, and no pending Tier 2 visit has a claim newer than ten minutes. The lease condition matches the installed `claim_next_chart_visit` single-flight guard. It avoids dispatching chart-only work while a visit is still claimed; expired claims remain eligible.

Existing upload maintenance, overdue audit handling, missing-queue recovery, Tier 1 queue checks, reference checks, destination, security-definer attributes and permissions are preserved. `CREATE OR REPLACE` preserves the existing function grants. No engine, calculation, RLS, schedule, report, ledger or client-email behavior is added.

The existing worker still performs AI preflight and may send the accepted internal `tier2_review_paused` alert. Existing unrelated queue/reference work may still wake the worker while a chart lease is held; the claim function remains the final single-flight guard. This proposal does not add an AI-backoff-aware wake filter or change worker concurrency.

## Undo

`undo.sql` restores the exact installed function captured at 14:40 UTC. It cannot recall HTTP requests or reverse completed reviews/findings/audit history. Apply only after confirming no intervening function change would be overwritten.

## Before application

1. Review both files in full and obtain separate approval; the manual-wake approval is not approval for this change.
2. Confirm real uploads are OFF and follow the backup/SQL approval procedure applicable to this function change.
3. Verify the installed function still equals the captured undo.
4. Use an isolated, network-blocked synthetic database to test: no work returns false; pending running Tier 2 returns true; recent pending claim blocks chart-only dispatch; expired claim allows it; qa_pending/completed Tier 2 does not wake; existing Tier 1/reference paths still wake; two competing claim calls cannot take separate visits simultaneously.
5. If approved, apply once through a numbered migration and keep canonical mirrors byte-identical; verify grants and installed definition. These proposal files are not migrations.

SQL execution and isolated acceptance tests were not run. No deployment is implied by saving these files.