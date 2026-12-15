-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 197 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797424292601 THEN RAISE EXCEPTION 'STOP: apply 0196 first (197 journal rows)'; END IF;
END $journal$;

-- 0197: Plan-limit message states what the request needs and what is left; limits and counting are unchanged.
DO $preflight$ BEGIN
  IF md5(pg_get_functiondef('public.plan_usage_guard()'::regprocedure)) IS DISTINCT FROM 'e6b4dbbafc24ec2498e01b11114c3ecd' THEN RAISE EXCEPTION 'STOP: plan_usage_guard baseline changed'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.plan_usage_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o uuid; lim int; used int; added int; before int; k text := tg_argv[0]; pl text; what text; per text := 'month';
begin
  for o, added in select n.org_id, count(*)::int from new_rows n group by n.org_id loop
    lim := public.plan_limit(o, k);
    continue when lim is null;
    pl := public.plan_label(public.org_plan(o));
    if k = 'appeal_letters_month' then
      select count(*) into used from appeals where org_id = o and created_at >= date_trunc('month', now());
      what := format('%s appeal letters a month', lim);
    elsif k = 'scrub_claims_month' then
      select count(*) into used from scrub_claims c join scrub_batches b on b.id = c.batch_id where c.org_id = o and b.created_at >= date_trunc('month', now());
      what := format('%s scrubber claims a month', lim);
    else
      select count(*) into used from sample_encounters e join audit_runs r on r.id = e.run_id where e.org_id = o and r.created_at >= date_trunc('quarter', now());
      what := format('%s Tier 2 charts a quarter', lim); per := 'quarter';
    end if;
    -- used already contains this request's rows; say so when the allowance was not used up before it.
    before := greatest(used - added, 0);
    if used > lim and before < lim then
      raise exception '%', format('PLAN_LIMIT: Your %s plan includes %s. This request needs %s and %s are left this %s (%s used). Talk to us to raise the limit.', pl, what, added, lim - before, per, before) using errcode = 'P0403';
    elsif used > lim then
      raise exception '%', format('PLAN_LIMIT: Your %s plan includes %s, and this period''s are used. Talk to us to raise the limit.', pl, what) using errcode = 'P0403';
    end if;
  end loop;
  return null;
end $function$;
ALTER FUNCTION public.plan_usage_guard() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.plan_usage_guard() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.plan_usage_guard() TO service_role;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('2308d9e56687606e40390d3a2468dd8ae3b2abc782f28760a999ede8d17a7465', 1797510692601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '2308d9e56687606e40390d3a2468dd8ae3b2abc782f28760a999ede8d17a7465' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 198 THEN RAISE EXCEPTION 'STOP: 0197 must be the latest migration'; END IF;
  IF md5(pg_get_functiondef('public.plan_usage_guard()'::regprocedure)) IS DISTINCT FROM '63c6e52c074cb7b10f85cecb1469de54' THEN RAISE EXCEPTION 'STOP: plan_usage_guard changed after 0197'; END IF;
END $undo_guard$;
CREATE OR REPLACE FUNCTION public.plan_usage_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o uuid; lim int; used int; k text := tg_argv[0]; pl text; what text;
begin
  for o in select distinct n.org_id from new_rows n loop
    lim := public.plan_limit(o, k);
    continue when lim is null;
    pl := public.plan_label(public.org_plan(o));
    if k = 'appeal_letters_month' then
      select count(*) into used from appeals where org_id = o and created_at >= date_trunc('month', now());
      what := format('%s appeal letters a month', lim);
    elsif k = 'scrub_claims_month' then
      select count(*) into used from scrub_claims c join scrub_batches b on b.id = c.batch_id where c.org_id = o and b.created_at >= date_trunc('month', now());
      what := format('%s scrubber claims a month', lim);
    else
      select count(*) into used from sample_encounters e join audit_runs r on r.id = e.run_id where e.org_id = o and r.created_at >= date_trunc('quarter', now());
      what := format('%s Tier 2 charts a quarter', lim);
    end if;
    if used > lim then
      raise exception '%', format('PLAN_LIMIT: Your %s plan includes %s, and this period''s are used. Talk to us to raise the limit.', pl, what) using errcode = 'P0403';
    end if;
  end loop;
  return null;
end $function$;
ALTER FUNCTION public.plan_usage_guard() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.plan_usage_guard() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.plan_usage_guard() TO service_role;
DELETE FROM drizzle.__drizzle_migrations WHERE hash='2308d9e56687606e40390d3a2468dd8ae3b2abc782f28760a999ede8d17a7465' AND created_at=1797510692601;
COMMIT;
*/
