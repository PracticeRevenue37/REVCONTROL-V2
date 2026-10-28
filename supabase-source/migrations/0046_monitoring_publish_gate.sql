-- Monthly monitoring follow-up: underpayment trend/alert uses the month's audit-run underpayment figure;
-- practices see a month's alerts and get the summary email only once that month's report is published.
-- Engine SQL and audit math are unchanged (this reads engine output only).

create or replace function public.monitoring_compute_metrics(p_org uuid, p_month date) returns int
language plpgsql security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month')::date; n int := 0; v_snap date;
begin
  delete from monthly_metrics where org_id = p_org and month = m0;
  -- denial rate by payer and overall (claim lines by date of service)
  insert into monthly_metrics (org_id, month, metric, payer_id, value, volume)
  select p_org, m0, 'denial_rate', x.payer_id, round(100.0 * x.denied / nullif(x.total,0), 2), x.total from (
    select c.payer_id, count(*) total, count(*) filter (where exists (select 1 from denials d where d.claim_line_id = l.id)) denied
      from claim_lines l join claims c on c.id = l.claim_id
     where l.org_id = p_org and c.dos >= m0 and c.dos < m1 group by grouping sets ((c.payer_id), ())) x
   where x.total > 0;
  -- net collection rate (paid / allowed)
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
  -- days in A/R: latest snapshot in the month / average daily charges over the 3 months ending with it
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
revoke execute on function public.monitoring_compute_metrics(uuid, date) from public, anon, authenticated;

create or replace function public.monitoring_action_for(p_metric text, p_code text) returns text
language sql immutable as $$
  select case
    when p_metric = 'denial_rate' and p_code in ('16','252','CO-16') then 'Missing or invalid claim information: tighten claim scrubber edits for required fields before submission.'
    when p_metric = 'denial_rate' and p_code in ('197','15','198','CO-197') then 'Prior authorization denials: check the payer''s current authorization list and add an auth check at scheduling.'
    when p_metric = 'denial_rate' and p_code in ('50','CO-50') then 'Medical necessity denials: review diagnosis pointers against the payer''s coverage policy (LCD).'
    when p_metric = 'denial_rate' and p_code in ('97','B','CO-97','236') then 'Bundling denials: review NCCI edits and modifier use on the CPTs listed.'
    when p_metric = 'denial_rate' and p_code in ('29','CO-29') then 'Timely filing denials: shorten charge lag and check submission queues.'
    when p_metric = 'denial_rate' and p_code in ('27','26','31','CO-27') then 'Eligibility denials: verify coverage at check-in for every visit.'
    when p_metric = 'denial_rate' and p_code in ('22','CO-22') then 'Coordination of benefits: confirm primary/secondary order at intake.'
    when p_metric = 'denial_rate' and p_code in ('18','CO-18') then 'Duplicate claim denials: check resubmission workflow and claim status before re-sending.'
    when p_metric = 'denial_rate' then 'Review this payer''s denials by reason code and appeal recoverable ones from the Appeals workbench.'
    when p_metric = 'net_collection_rate' then 'Collections fell: work open denials and short payments, and confirm patient balances are being billed.'
    when p_metric = 'underpayment_usd' then 'Underpayments rose: compare the CPTs listed against your fee schedule and dispute payer underpayments.'
    when p_metric = 'days_in_ar' then 'A/R slowed: follow up on aged claims with the payers listed, oldest first.'
    else 'Review this change with your billing team.' end
$$;

create or replace function public.monitoring_detect(p_org uuid, p_month date) returns int
language plpgsql security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; r record; st record; v_prev numeric; v_sd_hit boolean; v_tg_hit boolean;
        v_target numeric; v_drivers jsonb; v_top text; v_adverse boolean; v_sev text; n int := 0;
begin
  for r in select * from monthly_metrics where org_id = p_org and month = m0 and value is not null loop
    if r.metric = 'denial_rate' and r.volume < 20 then continue; end if;   -- too few lines to judge
    select avg(value) mean, stddev_samp(value) sd, count(*) cnt into st from monthly_metrics h
     where h.org_id = p_org and h.metric = r.metric and h.payer_id is not distinct from r.payer_id
       and h.month >= (m0 - interval '6 months') and h.month < m0 and h.value is not null;
    select value into v_prev from monthly_metrics h where h.org_id = p_org and h.metric = r.metric
       and h.payer_id is not distinct from r.payer_id and h.month = (m0 - interval '1 month')::date;
    v_adverse := case when r.metric = 'net_collection_rate' then r.value < coalesce(st.mean, r.value) else r.value > coalesce(st.mean, r.value) end;
    v_sd_hit := st.cnt >= 3 and coalesce(st.sd,0) > 0 and abs(r.value - st.mean) > 2 * st.sd and v_adverse;
    v_target := case r.metric when 'denial_rate' then 5 when 'days_in_ar' then 35 when 'net_collection_rate' then 96 else null end;
    v_tg_hit := v_prev is not null and case r.metric
        when 'denial_rate' then (v_prev < 5 and r.value >= 5) or (r.value - v_prev >= 4)
        when 'days_in_ar' then v_prev <= 35 and r.value > 35
        when 'net_collection_rate' then v_prev >= 96 and r.value < 96
        else false end;
    if not (v_sd_hit or v_tg_hit) then continue; end if;
    v_sev := case when (v_sd_hit and v_tg_hit) or (r.metric = 'denial_rate' and v_prev is not null and r.value - v_prev >= 8) then 'high' else 'medium' end;

    -- likely driver: counts and shares only, no dollar amounts or patient data
    if r.metric in ('denial_rate','net_collection_rate') then
      select coalesce(jsonb_agg(x order by x.cnt desc), '[]') into v_drivers from (
        select 'CARC' kind, d.carc code, count(*) cnt,
               (select count(*) from denials d2 join claim_lines l2 on l2.id = d2.claim_line_id join claims c2 on c2.id = l2.claim_id
                 where d2.org_id = p_org and d2.carc = d.carc and c2.dos >= (m0 - interval '1 month') and c2.dos < m0
                   and (r.payer_id is null or c2.payer_id = r.payer_id)) prev_cnt,
               (select string_agg(distinct l3.cpt, ', ') from denials d3 join claim_lines l3 on l3.id = d3.claim_line_id join claims c3 on c3.id = l3.claim_id
                 where d3.org_id = p_org and d3.carc = d.carc and c3.dos >= m0 and c3.dos < (m0 + interval '1 month')
                   and (r.payer_id is null or c3.payer_id = r.payer_id)) cpts
          from denials d join claim_lines l on l.id = d.claim_line_id join claims c on c.id = l.claim_id
         where d.org_id = p_org and c.dos >= m0 and c.dos < (m0 + interval '1 month') and (r.payer_id is null or c.payer_id = r.payer_id)
         group by d.carc order by count(*) desc limit 3) x;
    elsif r.metric = 'underpayment_usd' then
      -- CPTs with the most underpaid lines in the month's audit run (line counts only, no dollars)
      select coalesce(jsonb_agg(x order by x.cnt desc), '[]') into v_drivers from (
        select 'CPT' kind, e->>'cpt' code, sum((e->>'lines')::int) cnt
          from audit_runs ar join engine_jobs j on j.run_id = ar.id and j.engine = 'underpayment' and j.status = 'done',
               jsonb_array_elements(coalesce(j.metrics->'by_cpt', '[]')) e
         where ar.org_id = p_org and ar.monitoring_month = m0
         group by e->>'cpt' order by 3 desc limit 3) x;
    else
      select coalesce(jsonb_agg(x order by x.share desc), '[]') into v_drivers from (
        select 'Payer' kind, coalesce(p.standard_name, p.name, 'Unknown payer') code,
               round(100.0 * sum(a.balance) / nullif((select sum(balance) from ar_snapshots where org_id = p_org and as_of = (select max(as_of) from ar_snapshots where org_id = p_org and as_of < (m0 + interval '1 month'))),0)) share
          from ar_snapshots a left join payers p on p.id = a.payer_id
         where a.org_id = p_org and a.as_of = (select max(as_of) from ar_snapshots where org_id = p_org and as_of < (m0 + interval '1 month'))
         group by 2 order by 3 desc nulls last limit 3) x;
    end if;
    v_top := v_drivers -> 0 ->> 'code';

    insert into monitoring_alerts (org_id, month, metric, payer_id, payer_name, rule, severity, prev_value, value,
                                   baseline_mean, baseline_sd, target, drivers, suggested_action)
    values (p_org, m0, r.metric, r.payer_id,
            (select coalesce(standard_name, name) from payers where id = r.payer_id),
            case when v_sd_hit and v_tg_hit then 'stddev+target' when v_sd_hit then 'stddev' else 'target' end,
            v_sev, v_prev, r.value, round(st.mean, 2), round(st.sd, 2), v_target, v_drivers,
            public.monitoring_action_for(r.metric, v_top))
    on conflict (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid)) do update
      set rule = excluded.rule, severity = excluded.severity, prev_value = excluded.prev_value, value = excluded.value,
          baseline_mean = excluded.baseline_mean, baseline_sd = excluded.baseline_sd, drivers = excluded.drivers,
          suggested_action = excluded.suggested_action, updated_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.monitoring_detect(uuid, date) from public, anon, authenticated;

create or replace function public.monitoring_monthly_tick(p_today date default current_date, p_org uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o record; v_month date := (date_trunc('month', p_today) - interval '1 month')::date; v_last timestamptz; v_prev uuid;
        v_run uuid; i int; out jsonb := '[]'; v_alerts int;
begin
  for o in select id from organizations where plan = 'monitoring' and phi_purged_at is null and (p_org is null or id = p_org) loop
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
    for i in 0..11 loop perform public.monitoring_compute_metrics(o.id, (v_month - make_interval(months => i))::date); end loop;
    v_alerts := public.monitoring_detect(o.id, v_month);
    -- the monthly summary email is sent when this month's report is published (monitoring_on_report)
    out := out || jsonb_build_object('org_id', o.id, 'run_id', v_run, 'month', v_month, 'alerts', v_alerts);
  end loop;
  return out;
end $$;
revoke execute on function public.monitoring_monthly_tick(date, uuid) from public, anon, authenticated;
grant execute on function public.monitoring_monthly_tick(date, uuid) to service_role;

-- Is this org-month's monitoring report currently published?
create or replace function public.monitoring_month_published(p_org uuid, p_month date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from audit_runs ar join reports rp on rp.run_id = ar.id
                  where ar.org_id = p_org and ar.monitoring_month = date_trunc('month', p_month)::date
                    and rp.published_at is not null and rp.unpublished_at is null)
$$;
revoke execute on function public.monitoring_month_published(uuid, date) from public, anon;
grant execute on function public.monitoring_month_published(uuid, date) to authenticated, service_role;

-- Alerts: practice_owner/practice_member only after the month's report is published;
-- coders (assigned) and admins straight away (review); sales read-only as before.
drop policy if exists "Alerts readable by practice, assigned staff and sales" on public.monitoring_alerts;
create policy "Alerts readable by staff now, practice after publish" on public.monitoring_alerts
  for select to authenticated using (
    (public.can_manage_actions(org_id) and not public.is_practice_user(org_id))
    or public.current_app_role() = 'sales'
    or (public.is_practice_user(org_id) and public.monitoring_month_published(org_id, month)));

create or replace function public.monitoring_set_alert_status(p_alert uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_month date;
begin
  select org_id, month into v_org, v_month from monitoring_alerts where id = p_alert;
  if v_org is null or not public.can_manage_actions(v_org)
     or (public.is_practice_user(v_org) and not public.monitoring_month_published(v_org, v_month)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_status not in ('open','acknowledged','resolved') then raise exception 'Unknown status' using errcode = '22023'; end if;
  update monitoring_alerts set status = p_status, updated_at = now() where id = p_alert;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'alert_' || p_status, 'monitoring_alerts', p_alert);
end $$;
revoke execute on function public.monitoring_set_alert_status(uuid, text) from public, anon;
grant execute on function public.monitoring_set_alert_status(uuid, text) to authenticated;

-- When a monthly run's report is built (held or published): refresh the month's metrics/alerts from the run.
-- When it becomes published: queue the monthly summary email (link only, deduplicated per org-month).
create or replace function public.monitoring_on_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_month date;
begin
  select monitoring_month into v_month from audit_runs where id = new.run_id;
  if v_month is null then return new; end if;
  if tg_op = 'INSERT' then
    perform public.monitoring_compute_metrics(new.org_id, v_month);
    perform public.monitoring_detect(new.org_id, v_month);
  end if;
  if new.published_at is not null and new.unpublished_at is null
     and (tg_op = 'INSERT' or old.published_at is null) then
    perform public.queue_email(new.org_id, 'monitoring_summary', jsonb_build_object('path', '/app/trends'),
                               'monitoring:' || new.org_id || ':' || v_month);
  end if;
  return new;
end $$;
revoke execute on function public.monitoring_on_report() from public, anon, authenticated;
drop trigger if exists reports_monitoring on public.reports;
create trigger reports_monitoring after insert or update of published_at on public.reports
  for each row execute function public.monitoring_on_report();
