-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 202 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797856292601 THEN RAISE EXCEPTION 'STOP: apply 0201 first (202 journal rows)'; END IF;
END $journal$;

-- 0202: Trends and Alerts history from a published Tier 1 audit.
-- A published Tier 1 audit (not a monthly monitoring run) fills monthly_metrics for its service months with rows
-- labelled source = 'audit_backfill' and source_run_id = the audit run. Real monitoring rows (source = 'monitoring') always win.
-- Saved reports, report numbers, engine output and audit math are not changed. No email, CRM or other outbound call.
DO $preflight$ BEGIN
  IF to_regclass('public.monthly_metrics') IS NULL OR to_regclass('public.monitoring_alerts') IS NULL OR to_regclass('public.audit_runs') IS NULL OR to_regclass('public.findings') IS NULL THEN RAISE EXCEPTION 'STOP: monitoring tables missing (apply 0043-0045 first)'; END IF;
  IF to_regprocedure('public.monitoring_compute_metrics(uuid,date)') IS NULL OR to_regprocedure('public.monitoring_detect(uuid,date)') IS NULL OR to_regprocedure('public.monitoring_month_published(uuid,date)') IS NULL THEN RAISE EXCEPTION 'STOP: 0043-0045 monitoring functions missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid = 'public.monitoring_compute_metrics(uuid,date)'::regprocedure AND position('delete from monthly_metrics where org_id = p_org and month = m0;' IN pg_get_functiondef(oid)) > 0) THEN RAISE EXCEPTION 'STOP: monitoring_compute_metrics differs from 0044'; END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'monthly_metrics' AND column_name IN ('source', 'source_run_id')) THEN RAISE EXCEPTION 'STOP: monthly_metrics source columns already exist'; END IF;
  IF to_regprocedure('public.monitoring_backfill_from_audit(uuid)') IS NOT NULL OR to_regprocedure('public.audit_run_published(uuid)') IS NOT NULL OR to_regprocedure('public.monitoring_backfill_visible(uuid,date)') IS NOT NULL THEN RAISE EXCEPTION 'STOP: 0202 functions already exist'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'monthly_metrics' AND policyname = 'Metrics readable by staff now, practice after publish') THEN RAISE EXCEPTION 'STOP: monthly_metrics policy differs from 0045'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'monitoring_alerts' AND policyname = 'Alerts readable by staff now, practice after publish') THEN RAISE EXCEPTION 'STOP: monitoring_alerts policy differs from 0044'; END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'reports_trends_backfill') THEN RAISE EXCEPTION 'STOP: reports_trends_backfill already exists'; END IF;
END $preflight$;

-- 1. Source columns. Existing rows are monitoring rows; the unique key is unchanged, so a real row and a backfill row can never coexist.
ALTER TABLE public.monthly_metrics
  ADD COLUMN source text NOT NULL DEFAULT 'monitoring' CHECK (source IN ('monitoring', 'audit_backfill')),
  ADD COLUMN source_run_id uuid REFERENCES public.audit_runs(id) ON DELETE CASCADE;
CREATE INDEX monthly_metrics_source_run_idx ON public.monthly_metrics (source_run_id) WHERE source_run_id IS NOT NULL;

-- 2. Monitoring recompute: replaces only monitoring rows; a real monitoring value replaces a backfilled value for the same key.
--    Body is the 0044 body with the scoped delete and the upserts. CREATE OR REPLACE keeps the existing EXECUTE grants.
CREATE OR REPLACE FUNCTION public.monitoring_compute_metrics(p_org uuid, p_month date) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month')::date; n int := 0; v_snap date;
begin
  delete from monthly_metrics where org_id = p_org and month = m0 and source = 'monitoring';
  insert into monthly_metrics (org_id, month, metric, payer_id, value, volume)
  select p_org, m0, 'denial_rate', x.payer_id, round(100.0 * x.denied / nullif(x.total,0), 2), x.total from (
    select c.payer_id, count(*) total, count(*) filter (where exists (select 1 from denials d where d.claim_line_id = l.id)) denied
      from claim_lines l join claims c on c.id = l.claim_id
     where l.org_id = p_org and c.dos >= m0 and c.dos < m1 group by grouping sets ((c.payer_id), ())) x
   where x.total > 0
  on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'monitoring', source_run_id = null;
  insert into monthly_metrics (org_id, month, metric, value, volume)
  select p_org, m0, 'net_collection_rate', round(100.0 * sum(coalesce(l.paid,0)) / nullif(sum(l.allowed),0), 2), count(*)
    from claim_lines l join claims c on c.id = l.claim_id
   where l.org_id = p_org and c.dos >= m0 and c.dos < m1 and l.allowed > 0 having count(*) > 0
  on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'monitoring', source_run_id = null;
  -- underpayments: the underpayment figure from this month's monitoring audit run (same figure as the report); no run -> no value
  insert into monthly_metrics (org_id, month, metric, value, volume)
  select p_org, m0, 'underpayment_usd', (j.metrics->'underpayment'->>'period_variance_usd')::numeric,
         coalesce((j.metrics->'underpayment'->>'underpaid_lines')::int, 0)
    from audit_runs ar join lateral (select jsonb_build_object('underpayment', metrics) metrics from engine_jobs
                                      where run_id = ar.id and engine = 'underpayment' and status = 'done' limit 1) j on true
   where ar.org_id = p_org and ar.monitoring_month = m0
     and j.metrics->'underpayment'->>'period_variance_usd' is not null
  on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'monitoring', source_run_id = null;
  select max(as_of) into v_snap from ar_snapshots where org_id = p_org and as_of >= m0 and as_of < m1;
  if v_snap is not null then
    insert into monthly_metrics (org_id, month, metric, value, volume)
    select p_org, m0, 'days_in_ar', round(b.bal / nullif(ch.amt / nullif((m1 - (m0 - interval '2 months')::date),0), 0), 1), 1
      from (select sum(balance) bal from ar_snapshots where org_id = p_org and as_of = v_snap) b,
           (select sum(l.charge) amt from claim_lines l join claims c on c.id = l.claim_id
             where l.org_id = p_org and c.dos >= (m0 - interval '2 months') and c.dos < m1) ch
     where ch.amt > 0
    on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
    do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'monitoring', source_run_id = null;
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- 3. Visibility helpers for the practice read policies. Practice sees a backfilled row only while its audit report is published.
CREATE FUNCTION public.audit_run_published(p_run uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM reports rp WHERE rp.run_id = p_run AND rp.published_at IS NOT NULL AND rp.unpublished_at IS NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.audit_run_published(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.audit_run_published(uuid) TO authenticated, service_role;

-- A month's alerts are visible to practice from backfill only while no monitoring rows exist for that month.
CREATE FUNCTION public.monitoring_backfill_visible(p_org uuid, p_month date) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM monthly_metrics mm WHERE mm.org_id = p_org AND mm.month = date_trunc('month', p_month)::date
                    AND mm.source = 'audit_backfill' AND public.audit_run_published(mm.source_run_id))
     AND NOT EXISTS (SELECT 1 FROM monthly_metrics mm WHERE mm.org_id = p_org AND mm.month = date_trunc('month', p_month)::date
                    AND mm.source = 'monitoring')
$$;
REVOKE EXECUTE ON FUNCTION public.monitoring_backfill_visible(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.monitoring_backfill_visible(uuid, date) TO authenticated, service_role;

-- 4. Backfill for one published Tier 1 audit. Idempotent: it replaces only its own rows and never touches monitoring rows.
CREATE FUNCTION public.monitoring_backfill_from_audit(p_run uuid) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  r audit_runs; m0 date; m1 date; v_first date; v_end date; v_snap date; v_snap_m0 date; v_snap_m1 date; v_last date; n int;
begin
  select * into r from audit_runs where id = p_run;
  if r.id is null or r.tier <> 1 or r.monitoring_month is not null or r.period_start is null or r.period_end is null then return 0; end if;
  if not public.audit_run_published(p_run) then return 0; end if;

  -- only this run's own backfill rows are replaced
  delete from monthly_metrics where source = 'audit_backfill' and source_run_id = p_run;

  v_end := date_trunc('month', r.period_end)::date;
  v_first := greatest(date_trunc('month', r.period_start)::date, (v_end - interval '11 months')::date);
  for m0 in select generate_series(v_first, v_end, interval '1 month')::date loop
    m1 := (m0 + interval '1 month')::date;

    insert into monthly_metrics (org_id, month, metric, payer_id, value, volume, source, source_run_id)
    select r.org_id, m0, 'denial_rate', x.payer_id, round(100.0 * x.denied / nullif(x.total,0), 2), x.total, 'audit_backfill', r.id from (
      select c.payer_id, count(*) total, count(*) filter (where exists (select 1 from denials d where d.claim_line_id = l.id)) denied
        from claim_lines l join claims c on c.id = l.claim_id
       where l.org_id = r.org_id and c.dos >= m0 and c.dos < m1 group by grouping sets ((c.payer_id), ())) x
     where x.total > 0
    on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
    do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'audit_backfill', source_run_id = excluded.source_run_id
      where monthly_metrics.source = 'audit_backfill';

    insert into monthly_metrics (org_id, month, metric, payer_id, value, volume, source, source_run_id)
    select r.org_id, m0, 'net_collection_rate', null, round(100.0 * sum(coalesce(l.paid,0)) / nullif(sum(l.allowed),0), 2), count(*), 'audit_backfill', r.id
      from claim_lines l join claims c on c.id = l.claim_id
     where l.org_id = r.org_id and c.dos >= m0 and c.dos < m1 and l.allowed > 0 having count(*) > 0
    on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
    do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'audit_backfill', source_run_id = excluded.source_run_id
      where monthly_metrics.source = 'audit_backfill';

    -- underpayments: the same flagged lines the audit's underpayment engine saved, summed by service month (expected - allowed)
    if exists (select 1 from engine_jobs j where j.run_id = p_run and j.engine = 'underpayment' and j.status = 'done') then
      insert into monthly_metrics (org_id, month, metric, payer_id, value, volume, source, source_run_id)
      select r.org_id, m0, 'underpayment_usd', null, round(coalesce(sum(x.e - cl.allowed), 0), 2), count(*), 'audit_backfill', r.id
        from findings f, lateral jsonb_to_recordset(coalesce(f.evidence->'line_detail', '[]'::jsonb)) as x(id text, e numeric)
             join claim_lines cl on cl.id = x.id::uuid join claims c on c.id = cl.claim_id
       where f.run_id = p_run and f.engine = 'underpayment' and c.dos >= m0 and c.dos < m1
      on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
      do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'audit_backfill', source_run_id = excluded.source_run_id
        where monthly_metrics.source = 'audit_backfill';
    end if;
  end loop;

  -- A/R days only for the month of the audit's latest A/R snapshot (no history is invented)
  select max(as_of) into v_snap from ar_snapshots where org_id = r.org_id and as_of >= r.period_start and as_of <= r.period_end;
  if v_snap is not null then
    v_snap_m0 := date_trunc('month', v_snap)::date;
    v_snap_m1 := (v_snap_m0 + interval '1 month')::date;
    insert into monthly_metrics (org_id, month, metric, payer_id, value, volume, source, source_run_id)
    select r.org_id, v_snap_m0, 'days_in_ar', null, round(b.bal / nullif(ch.amt / nullif((v_snap_m1 - (v_snap_m0 - interval '2 months')::date),0), 0), 1), 1, 'audit_backfill', r.id
      from (select sum(balance) bal from ar_snapshots where org_id = r.org_id and as_of = v_snap) b,
           (select sum(l.charge) amt from claim_lines l join claims c on c.id = l.claim_id
             where l.org_id = r.org_id and c.dos >= (v_snap_m0 - interval '2 months') and c.dos < v_snap_m1) ch
     where ch.amt > 0
    on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid))
    do update set value = excluded.value, volume = excluded.volume, computed_at = now(), source = 'audit_backfill', source_run_id = excluded.source_run_id
      where monthly_metrics.source = 'audit_backfill';
  end if;

  -- Alerts: the rules run once, for the newest backfilled month, so the earlier months supply the six-month baseline.
  -- Skipped when that month already has monitoring rows, so a real monitoring alert is never overwritten.
  select max(month) into v_last from monthly_metrics where org_id = r.org_id and source = 'audit_backfill' and source_run_id = p_run;
  if v_last is not null and not exists (select 1 from monthly_metrics where org_id = r.org_id and month = v_last and source = 'monitoring') then
    perform public.monitoring_detect(r.org_id, v_last);
  end if;

  select count(*) into n from monthly_metrics where source = 'audit_backfill' and source_run_id = p_run;
  return n;
end $$;
REVOKE EXECUTE ON FUNCTION public.monitoring_backfill_from_audit(uuid) FROM PUBLIC, anon, authenticated;

-- 5. Trigger: runs on publish of a Tier 1 audit. It never blocks publishing; a failure logs a fixed message only.
CREATE FUNCTION public.monitoring_on_audit_publish() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.published_at IS NULL OR NEW.unpublished_at IS NOT NULL OR NEW.run_id IS NULL THEN RETURN NEW; END IF;
  BEGIN
    PERFORM public.monitoring_backfill_from_audit(NEW.run_id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'trends backfill skipped for an audit report';
  END;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.monitoring_on_audit_publish() FROM PUBLIC, anon;
CREATE TRIGGER reports_trends_backfill AFTER INSERT OR UPDATE OF published_at ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.monitoring_on_audit_publish();

-- 6. Practice read policies: real monitoring rows keep the monitoring publish gate; backfilled rows follow their audit's publication.
DROP POLICY "Metrics readable by staff now, practice after publish" ON public.monthly_metrics;
CREATE POLICY "Metrics readable by staff now, practice after publish" ON public.monthly_metrics
  FOR SELECT TO authenticated USING (
    (public.can_manage_actions(org_id) AND NOT public.is_practice_user(org_id))
    OR (public.is_practice_user(org_id) AND (public.monitoring_month_published(org_id, month)
        OR (source = 'audit_backfill' AND public.audit_run_published(source_run_id)))));

DROP POLICY "Alerts readable by staff now, practice after publish" ON public.monitoring_alerts;
CREATE POLICY "Alerts readable by staff now, practice after publish" ON public.monitoring_alerts
  FOR SELECT TO authenticated USING (
    (public.can_manage_actions(org_id) AND NOT public.is_practice_user(org_id))
    OR public.current_app_role() = 'sales'
    OR (public.is_practice_user(org_id) AND (public.monitoring_month_published(org_id, month)
        OR public.monitoring_backfill_visible(org_id, month))));

-- 7. One-time backfill for audits already published. Oldest first, so a newer audit's rows win for an overlapping month.
DO $backfill_existing$
DECLARE rr record;
BEGIN
  FOR rr IN
    SELECT ar.id FROM audit_runs ar
     WHERE ar.tier = 1 AND ar.monitoring_month IS NULL
       AND EXISTS (SELECT 1 FROM reports rp WHERE rp.run_id = ar.id AND rp.published_at IS NOT NULL AND rp.unpublished_at IS NULL)
     ORDER BY ar.created_at, ar.id
  LOOP
    PERFORM public.monitoring_backfill_from_audit(rr.id);
  END LOOP;
END $backfill_existing$;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('fa4d0f69e289c05241969f972774dbb539a76dd401eac55b6383ecba315fa580', 1797942692601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM 'fa4d0f69e289c05241969f972774dbb539a76dd401eac55b6383ecba315fa580' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 203 THEN RAISE EXCEPTION 'STOP: 0202 must be the latest migration'; END IF;
END $undo_guard$;
-- Restore the 0045 and 0044 read policies before the helper functions they no longer use are dropped.
DROP POLICY "Alerts readable by staff now, practice after publish" ON public.monitoring_alerts;
CREATE POLICY "Alerts readable by staff now, practice after publish" ON public.monitoring_alerts
  FOR SELECT TO authenticated USING ((public.can_manage_actions(org_id) AND NOT public.is_practice_user(org_id)) OR public.current_app_role() = 'sales' OR (public.is_practice_user(org_id) AND public.monitoring_month_published(org_id, month)));
DROP POLICY "Metrics readable by staff now, practice after publish" ON public.monthly_metrics;
CREATE POLICY "Metrics readable by staff now, practice after publish" ON public.monthly_metrics
  FOR SELECT TO authenticated USING ((public.can_manage_actions(org_id) AND NOT public.is_practice_user(org_id)) OR (public.is_practice_user(org_id) AND public.monitoring_month_published(org_id, month)));
DROP TRIGGER reports_trends_backfill ON public.reports;
DROP FUNCTION public.monitoring_on_audit_publish();
DROP FUNCTION public.monitoring_backfill_from_audit(uuid);
DROP FUNCTION public.monitoring_backfill_visible(uuid, date);
DROP FUNCTION public.audit_run_published(uuid);
-- Restore the 0044 monitoring recompute body (its grants are unchanged by CREATE OR REPLACE)
create or replace function public.monitoring_compute_metrics(p_org uuid, p_month date) returns int
language plpgsql security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month')::date; n int := 0; v_snap date;
begin
  delete from monthly_metrics where org_id = p_org and month = m0;
  insert into monthly_metrics (org_id, month, metric, payer_id, value, volume)
  select p_org, m0, 'denial_rate', x.payer_id, round(100.0 * x.denied / nullif(x.total,0), 2), x.total from (
    select c.payer_id, count(*) total, count(*) filter (where exists (select 1 from denials d where d.claim_line_id = l.id)) denied
      from claim_lines l join claims c on c.id = l.claim_id
     where l.org_id = p_org and c.dos >= m0 and c.dos < m1 group by grouping sets ((c.payer_id), ())) x
   where x.total > 0;
  insert into monthly_metrics (org_id, month, metric, value, volume)
  select p_org, m0, 'net_collection_rate', round(100.0 * sum(coalesce(l.paid,0)) / nullif(sum(l.allowed),0), 2), count(*)
    from claim_lines l join claims c on c.id = l.claim_id
   where l.org_id = p_org and c.dos >= m0 and c.dos < m1 and l.allowed > 0 having count(*) > 0;
  -- underpayments: the underpayment figure from this month's monitoring audit run (same figure as the report); no run -> no value
  insert into monthly_metrics (org_id, month, metric, value, volume)
  select p_org, m0, 'underpayment_usd', (j.metrics->'underpayment'->>'period_variance_usd')::numeric,
         coalesce((j.metrics->'underpayment'->>'underpaid_lines')::int, 0)
    from audit_runs ar join lateral (select jsonb_build_object('underpayment', metrics) metrics from engine_jobs
                                      where run_id = ar.id and engine = 'underpayment' and status = 'done' limit 1) j on true
   where ar.org_id = p_org and ar.monitoring_month = m0
     and j.metrics->'underpayment'->>'period_variance_usd' is not null;
  select max(as_of) into v_snap from ar_snapshots where org_id = p_org and as_of >= m0 and as_of < m1;
  if v_snap is not null then
    insert into monthly_metrics (org_id, month, metric, value, volume)
    select p_org, m0, 'days_in_ar', round(b.bal / nullif(ch.amt / nullif((m1 - (m0 - interval '2 months')::date),0), 0), 1), 1
      from (select sum(balance) bal from ar_snapshots where org_id = p_org and as_of = v_snap) b,
           (select sum(l.charge) amt from claim_lines l join claims c on c.id = l.claim_id
             where l.org_id = p_org and c.dos >= (m0 - interval '2 months') and c.dos < m1) ch
     where ch.amt > 0;
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
-- Remove backfilled rows only, then the added columns (the source CHECK and index go with them)
DELETE FROM monthly_metrics WHERE source = 'audit_backfill';
DROP INDEX IF EXISTS public.monthly_metrics_source_run_idx;
ALTER TABLE public.monthly_metrics DROP COLUMN source_run_id, DROP COLUMN source;
DELETE FROM drizzle.__drizzle_migrations WHERE hash='fa4d0f69e289c05241969f972774dbb539a76dd401eac55b6383ecba315fa580' AND created_at=1797942692601;
COMMIT;
*/
