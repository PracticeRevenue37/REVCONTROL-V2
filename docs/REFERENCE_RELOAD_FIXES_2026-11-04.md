# Approved reference reload fixes — 4 November 2026

## Changes

- OIG manual download and uploaded LEIE CSV now use the scheduled staged path; no direct ref_leie inserts.
- SAM schedule reserves a persisted run. The minute worker downloads/stages, copies one 15,000-row part per later tick, then calls atomic activation. Partial rows live only in ref_sam_staging.
- Database leases prevent overlapping part imports; part tags allow replay after a worker interruption. Two-hour stale reloads fail with fixed codes. Failure alerts use the existing daily grouping.
- Reload results retain start, finish, version, source rows, processed rows, active rows and fixed error code; admin SELECT only, mutation RPCs service-only.
- Monitoring returns skipped / No new data for empty months. Server filters skip outcomes rather than calling runAudit with undefined.
- No audit engine definitions, clinical rules, or dollar calculations edited. No reload, audit, email test or publish initiated.

## Applied live migrations (exact SQL)

1. `drizzle/migrations/0102_reference_reload_saved_progress.sql`, exact mirror `supabase-source/migrations/0104_reference_reload_saved_progress.sql`.
2. `drizzle/migrations/0103_leie_staged_part_retry_safety.sql`, exact mirror `supabase-source/migrations/0105_leie_staged_part_retry_safety.sql`.

SQL is the complete contents of these files; already applied once, do not run again.
All 104 ledger entries are listed in `docs/LIVE_MIGRATION_INVENTORY_2026-11-04.md`.

## Verification

- Vitest: 27/27 pass across reference-reload, monitoring, sam-turnstile, audit-queue.
- Disposable PostgreSQL: exact migrations applied to synthetic-only fixtures; rollback assertions pass for concurrent reservation refusal, incomplete SAM/OIG activation refusal, old-list preservation, atomic replacement, success/failure result records, OIG part retry and empty-month no-audit skip.
- Latest automatic preview compilation: build OK.
- Live readback: both new tables have RLS; mutation/activation functions refuse authenticated and allow service_role. Active list metadata unchanged: LEIE 80,583, SAM 133,925. No saved reloads created by this task.
- Summit period readback: 1,429 claims / 1,913 lines.

## Historical investigation

- Reset event `System reset at Fiza's request`: 30 October 15:22:17.070494 UTC, actor resolves to Fiza (admin). Twelve older audit IDs referenced by log are missing; contemporaneous reset report confirms zero audits afterward.
- The requested roughly 15:50 UTC / $22,721 run cannot be conclusively linked to that earlier reset. The run created 16:09:56.437528 UTC, bc08a712, remains failed with Modifier use timeout.
- No retained exclusion dispatch jobs overlapping 3 November 07:00–15:28:44.866810 UTC, and no exclusion check records dated in that interval, for Test or real practices. Missing historical logs limit absolute proof of no unrecorded execution.

## Open verification / deployment

- These app changes require a new publish to reach the published snapshot. None requested in this task.
- Genuine admin-button acceptance and next scheduled SAM/OIG completion not exercised; no security bypass or live fixture insertion.
- Download/parsing still buffers parsed rows; timeout now 45 seconds, but full-extract resource limits still need observation on the next approved run.
- Existing source mirror has one extra signup migration and five nonexact mirrors; no history rewritten. Confirm signup provisioning before mirror cleanup/fresh staging build.
- No new secrets required. Admin email delivery still depends on sender-domain setup.
