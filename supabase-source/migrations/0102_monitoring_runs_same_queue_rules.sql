CREATE OR REPLACE FUNCTION public.monitoring_monthly_tick(p_today date DEFAULT CURRENT_DATE, p_org uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o record; v_month date := (date_trunc('month', p_today) - interval '1 month')::date; v_last timestamptz; v_prev uuid;
        v_run uuid; i int; out jsonb := '[]'; v_alerts int;
begin
  for o in select id from organizations where plan = 'monitoring' and phi_purged_at is null and (p_org is null or id = p_org)
               and (not coalesce(is_test, false) or p_org = id) loop  -- Test practices only when deliberately named
    if exists (select 1 from audit_runs where org_id = o.id and monitoring_month = v_month) then continue; end if;
    select max(created_at) into v_last from audit_runs where org_id = o.id and monitoring_month is not null;
    if not exists (select 1 from files where org_id = o.id and status = 'parsed' and created_at > coalesce(v_last, '-infinity'))
       and not exists (select 1 from sync_runs where org_id = o.id and coalesce(files,0) > 0 and finished_at > coalesce(v_last, '-infinity')) then
      continue;
    end if;
    select id into v_prev from audit_runs where org_id = o.id and tier = 1 order by created_at desc limit 1;
    insert into audit_runs (org_id, tier, status, period_start, period_end, monitoring_month, previous_run_id)
    values (o.id, 1, 'queued', v_month, (v_month + interval '1 month - 1 day')::date, v_month, v_prev)
    returning id into v_run;
    -- same checks as start_audit, so the run gets the normal queue, time limits and failure rules
    insert into engine_jobs (run_id, org_id, engine) select v_run, o.id, unnest(array['denials','ar','ncci','underpayment','em_distribution','modifiers','icd10','hygiene','specialty','exclusion','enrollment','workflow']);
    for i in 0..11 loop perform public.monitoring_compute_metrics(o.id, (v_month - make_interval(months => i))::date); end loop;
    v_alerts := public.monitoring_detect(o.id, v_month);
    -- the monthly summary email is sent when this month's report is published (monitoring_on_report)
    out := out || jsonb_build_object('org_id', o.id, 'run_id', v_run, 'month', v_month, 'alerts', v_alerts);
  end loop;
  return out;
end $function$;

CREATE OR REPLACE FUNCTION public.audit_cancel_overdue()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer := 0; r record;
begin
  -- A started run with no queued/running step for 15 minutes can never finish: fail it and alert admins.
  for r in select a.id from audit_runs a where a.tier = 1 and a.status in ('queued','running','scoring')
             and coalesce(a.started_at, a.created_at) < now() - interval '15 minutes'
             and not exists (select 1 from audit_job_runs j where j.run_id = a.id and j.status in ('queued','running')) loop
    update audit_runs set status = 'failed', finished_at = now(),
           totals = coalesce(totals, '{}'::jsonb) || jsonb_build_object('failure_reason', 'No checks were queued for this audit', 'failed_check', '_prepare')
     where id = r.id;
    perform public.audit_alert_engine_problem(r.id, 'no checks queued', true);
    n := n + 1;
  end loop;
  if not exists (select 1 from audit_job_runs where status = 'running') then return n; end if;
  for r in select pid from pg_stat_activity where application_name like 'revlens\_job:%' and state = 'active'
             and query_start < now() - interval '5 minutes' loop
    if pg_cancel_backend(r.pid) then n := n + 1; end if;
  end loop;
  for r in select id, run_id, engine, kind from audit_job_runs where status = 'running' and started_at < now() - interval '6 minutes' loop
    if r.kind = 'engine' then
      update engine_jobs set status = 'failed', error_code = 'ENGINE_TIMEOUT', error = 'Stopped after 5 minutes', finished_at = now()
       where run_id = r.run_id and engine = r.engine and status = 'running';
    end if;
    perform public.audit_job_finish(r.id, 'failed', 'ENGINE_TIMEOUT', null);
    n := n + 1;
  end loop;
  return n;
end $function$;
