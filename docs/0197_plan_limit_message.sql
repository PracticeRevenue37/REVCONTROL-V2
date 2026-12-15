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
