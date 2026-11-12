-- Monthly monitoring (PRD Prompt 11): plan flag, monthly Tier 1 runs, trend metrics, rule-based alerts.
-- Trend metrics are monitoring measures computed here from claim/remit data; engine SQL and audit math are untouched.

-- 1. Plan flag (admin-only, audit-logged)
alter table public.organizations add column if not exists plan text not null default 'free';
alter table public.organizations add constraint organizations_plan_check check (plan in ('free','monitoring'));

create or replace function public.guard_org_plan() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.plan is distinct from old.plan and coalesce(current_setting('app.allow_plan', true), '') <> 'on' then
    raise exception 'The plan can only be changed by an admin' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists organizations_guard_plan on public.organizations;
create trigger organizations_guard_plan before update on public.organizations
  for each row execute function public.guard_org_plan();

create or replace function public.admin_set_org_plan(p_org uuid, p_plan text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if p_plan not in ('free','monitoring') then raise exception 'Unknown plan' using errcode = '22023'; end if;
  perform set_config('app.allow_plan', 'on', true);
  update organizations set plan = p_plan where id = p_org;
  if not found then raise exception 'Unknown organization'; end if;
  perform set_config('app.allow_plan', '', true);
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), p_org, 'set_plan_' || p_plan, 'organizations', p_org);
end $$;
revoke execute on function public.admin_set_org_plan(uuid, text) from public, anon;
grant execute on function public.admin_set_org_plan(uuid, text) to authenticated;

-- 2. Monthly runs link to the previous run; one monitoring run per org per month
alter table public.audit_runs add column if not exists monitoring_month date;
alter table public.audit_runs add column if not exists previous_run_id uuid references public.audit_runs(id);
create unique index if not exists audit_runs_monitoring_month_uq on public.audit_runs (org_id, monitoring_month) where monitoring_month is not null;

-- 3. Monthly metrics
create table public.monthly_metrics (
  id bigserial primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  month date not null,
  metric text not null check (metric in ('denial_rate','days_in_ar','net_collection_rate','underpayment_usd')),
  payer_id uuid references public.payers(id) on delete cascade,
  value numeric,
  volume integer not null default 0,
  computed_at timestamptz not null default now()
);
create unique index monthly_metrics_uq on public.monthly_metrics (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid));
grant select on public.monthly_metrics to authenticated;
grant all on public.monthly_metrics to service_role;
grant usage, select on sequence public.monthly_metrics_id_seq to service_role;
alter table public.monthly_metrics enable row level security;
-- practice_owner/practice_member of the org, assigned coders, admins (can_manage_actions); sales: no metric rows. Writes only via functions.
create policy "Metrics readable by practice and assigned staff" on public.monthly_metrics
  for select to authenticated using (public.can_manage_actions(org_id));

-- 4. Alerts
create table public.monitoring_alerts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  month date not null,
  metric text not null,
  payer_id uuid references public.payers(id) on delete cascade,
  payer_name text,
  rule text not null check (rule in ('stddev','target','stddev+target')),
  severity text not null check (severity in ('medium','high')),
  prev_value numeric,
  value numeric,
  baseline_mean numeric,
  baseline_sd numeric,
  target numeric,
  drivers jsonb not null default '[]',
  suggested_action text not null,
  status text not null default 'open' check (status in ('open','acknowledged','resolved')),
  zoho_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index monitoring_alerts_uq on public.monitoring_alerts (org_id, month, metric, coalesce(payer_id, '00000000-0000-0000-0000-000000000000'::uuid));
grant select on public.monitoring_alerts to authenticated;
grant all on public.monitoring_alerts to service_role;
alter table public.monitoring_alerts enable row level security;
-- practice users, assigned coders and admins; sales read alerts (no PHI, follow-up work). Writes only via functions.
create policy "Alerts readable by practice, assigned staff and sales" on public.monitoring_alerts
  for select to authenticated using (public.can_manage_actions(org_id) or public.current_app_role() = 'sales');

-- Metric computation for one org-month (idempotent upsert)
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
  -- short-paid dollars vs allowed on remits for the month's lines
  insert into monthly_metrics (org_id, month, metric, value, volume)
  select p_org, m0, 'underpayment_usd', round(sum(greatest(coalesce(r.allowed,0) - coalesce(r.paid,0) - coalesce(r.patient_resp,0), 0)), 2), count(*)
    from remits r join claim_lines l on l.id = r.claim_line_id join claims c on c.id = l.claim_id
   where r.org_id = p_org and c.dos >= m0 and c.dos < m1 having count(*) > 0;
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
    when p_metric = 'underpayment_usd' then 'Short payments rose: compare the CPTs listed against your fee schedule and dispute payer underpayments.'
    when p_metric = 'days_in_ar' then 'A/R slowed: follow up on aged claims with the payers listed, oldest first.'
    else 'Review this change with your billing team.' end
$$;

-- Rule-based detection for one org-month (no AI)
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
      select coalesce(jsonb_agg(x order by x.cnt desc), '[]') into v_drivers from (
        select 'CPT' kind, l.cpt code, count(*) cnt
          from remits rm join claim_lines l on l.id = rm.claim_line_id join claims c on c.id = l.claim_id
         where rm.org_id = p_org and c.dos >= m0 and c.dos < (m0 + interval '1 month')
           and coalesce(rm.allowed,0) - coalesce(rm.paid,0) - coalesce(rm.patient_resp,0) > 0
         group by l.cpt order by count(*) desc limit 3) x;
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

-- Monthly tick: on the 3rd, for monitoring practices with new data since their last monitoring run.
-- Creates the Tier 1 run (queued; the app enqueues it), refreshes 12 months of metrics, detects alerts, queues the summary email.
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
    perform public.queue_email(o.id, 'monitoring_summary', jsonb_build_object('path', '/app/trends'), 'monitoring:' || o.id || ':' || v_month);
    out := out || jsonb_build_object('org_id', o.id, 'run_id', v_run, 'month', v_month, 'alerts', v_alerts);
  end loop;
  return out;
end $$;
revoke execute on function public.monitoring_monthly_tick(date, uuid) from public, anon, authenticated;
grant execute on function public.monitoring_monthly_tick(date, uuid) to service_role;

-- Alert centre status changes (practice users, assigned coders, admins), audit-logged
create or replace function public.monitoring_set_alert_status(p_alert uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from monitoring_alerts where id = p_alert;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status not in ('open','acknowledged','resolved') then raise exception 'Unknown status' using errcode = '22023'; end if;
  update monitoring_alerts set status = p_status, updated_at = now() where id = p_alert;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'alert_' || p_status, 'monitoring_alerts', p_alert);
end $$;
revoke execute on function public.monitoring_set_alert_status(uuid, text) from public, anon;
grant execute on function public.monitoring_set_alert_status(uuid, text) to authenticated;
