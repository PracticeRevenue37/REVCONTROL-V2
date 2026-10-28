-- =====================================================================
-- 0016 start-audit guard (additive only; no drops, no data changes)
-- Purpose:
--   1. Database-level guarantee of at most ONE active Tier 1 run per org,
--      so two quick clicks can never create duplicate audits.
--   2. Fast lookups used by start-audit and the status page.
--   3. Realtime updates for the status page (audit_runs, engine_jobs).
--      Existing RLS policies still decide which rows each user receives.
--
-- Before applying: confirm no org already has 2+ active Tier 1 runs:
--   select org_id, count(*) from audit_runs
--   where tier = 1 and status in ('queued','running','scoring') group by 1 having count(*) > 1;
-- If rows appear, mark the extra stuck runs 'failed' first, or the index creation fails.
--
-- Rollback (manual, not automatic):
--   drop index if exists audit_runs_one_active_tier1;
--   drop index if exists engine_jobs_run_idx;
--   drop index if exists files_org_status_type_idx;
--   alter publication supabase_realtime drop table public.audit_runs, public.engine_jobs;
-- =====================================================================

create unique index if not exists audit_runs_one_active_tier1
  on public.audit_runs (org_id)
  where tier = 1 and status in ('queued', 'running', 'scoring');

create index if not exists engine_jobs_run_idx on public.engine_jobs (run_id, engine);
create index if not exists files_org_status_type_idx on public.files (org_id, status, detected_type);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.audit_runs;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.engine_jobs;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
