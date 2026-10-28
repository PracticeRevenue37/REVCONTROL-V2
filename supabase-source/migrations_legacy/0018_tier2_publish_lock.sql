-- =====================================================================
-- 0018 Tier 2 publish idempotency (additive; no data changes)
-- One row per run = "first Tier 2 publish claimed". run-audit inserts it before
-- building the report; a second simultaneous request hits the primary key
-- (23505) and returns the already-created version instead of a new one.
-- Service role only: RLS on, no policies, no anon/authenticated grants.
-- Admin republish (with change note) does not use this lock and still creates
-- a new version on purpose. On publish failure only the lock row is removed.
--
-- Rollback (manual): drop table if exists public.report_publish_locks;
-- =====================================================================
create table if not exists public.report_publish_locks (
  run_id uuid primary key references public.audit_runs(id) on delete cascade,
  claimed_by uuid,
  claimed_at timestamptz not null default now()
);
grant all on public.report_publish_locks to service_role;
alter table public.report_publish_locks enable row level security;
