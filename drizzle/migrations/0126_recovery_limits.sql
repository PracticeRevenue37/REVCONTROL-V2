-- Recovery limits: minimum line, monthly work cap, past-deadline skip, display-only fee %. Audit math, findings and reports unchanged.
create table public.recovery_limits (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  min_line_usd numeric(12,2) check (min_line_usd is null or min_line_usd >= 0),
  max_lines_month integer check (max_lines_month is null or max_lines_month between 1 and 100000),
  fee_pct numeric(5,2) check (fee_pct is null or fee_pct between 0 and 100),
  reason text not null check (length(btrim(reason)) between 1 and 500),
  set_by uuid,
  set_at timestamptz not null default now()
);
grant select on public.recovery_limits to authenticated;
grant all on public.recovery_limits to service_role;
alter table public.recovery_limits enable row level security;
create policy "Admins read recovery limits" on public.recovery_limits for select to authenticated using (public.is_admin());

alter table public.recovery_ledger add column if not exists skip_reason text;
alter table public.recovery_events drop constraint if exists recovery_events_source_check;
alter table public.recovery_events add constraint recovery_events_source_check check (source = any (array['manual','835','sync','appeal','deadline']));

-- Denial lines carry the payer appeal deadline; other kinds have none stored (unknown).
create or replace function public.recovery_line_deadline(p_line uuid) returns date
language sql stable security definer set search_path = public as $$
  select min(d.appeal_deadline) from recovery_ledger l join denials d on d.claim_line_id = l.claim_line_id and d.org_id = l.org_id
   where l.id = p_line and l.kind = 'denial'
$$;
revoke all on function public.recovery_line_deadline(uuid) from public, anon, authenticated;

create or replace function public.recovery_worked_this_month(p_org uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(distinct ledger_id)::int from recovery_events
   where org_id = p_org and from_status = 'identified' and to_status = 'in_progress' and changed_at >= date_trunc('month', now())
$$;
revoke all on function public.recovery_worked_this_month(uuid) from public, anon, authenticated;

-- Refuses starting work on a line that is below the minimum, past its deadline, or over the monthly cap.
create or replace function public.recovery_assert_can_work(l recovery_ledger) returns void
language plpgsql stable security definer set search_path = public as $$
declare v_min numeric := 25; v_cap int; v_dl date; lim recovery_limits;
begin
  select * into lim from recovery_limits where org_id = l.org_id;
  v_min := coalesce(lim.min_line_usd, 25); v_cap := lim.max_lines_month;
  if l.identified_amount < v_min then raise exception 'Below minimum (%) — not worked', to_char(v_min, 'FM$999,999,990.00'); end if;
  v_dl := public.recovery_line_deadline(l.id);
  if v_dl is not null and v_dl < current_date then raise exception 'Past payer appeal deadline (%)', to_char(v_dl, 'DD Mon YYYY'); end if;
  if v_cap is not null and public.recovery_worked_this_month(l.org_id) >= v_cap then
    raise exception 'Monthly recovery limit reached (% lines) — remaining lines carry over to next month.', v_cap;
  end if;
end $$;
revoke all on function public.recovery_assert_can_work(recovery_ledger) from public, anon, authenticated;

create or replace function public.recovery_set_status(p_line uuid, p_status text, p_amount numeric, p_date date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l recovery_ledger; v_ok boolean; v_date date := coalesce(p_date, current_date);
begin
  select * into l from recovery_ledger where id = p_line for update;
  if l.id is null or not public.can_manage_actions(l.org_id) then raise exception 'Not allowed'; end if;
  v_ok := (l.status = 'identified' and p_status in ('in_progress','recovered','written_off','not_pursued'))
       or (l.status = 'in_progress' and p_status in ('identified','recovered','written_off','not_pursued'))
       or (l.status = 'won_awaiting_payment' and p_status in ('in_progress','written_off','not_pursued'))
       or (l.status in ('recovered','written_off','not_pursued') and p_status = 'in_progress');
  if not v_ok then raise exception 'This status change is not allowed'; end if;
  if v_date > current_date then raise exception 'The date cannot be in the future'; end if;
  if p_status = 'recovered' and (p_amount is null or p_amount <= 0) then raise exception 'Enter the recovered amount (more than $0)'; end if;
  if p_status = 'in_progress' and p_amount is not null and p_amount < 0 then raise exception 'The amount cannot be negative'; end if;
  -- Recovery limits apply only when new work starts on an identified line.
  if l.status = 'identified' and p_status = 'in_progress' then perform public.recovery_assert_can_work(l); end if;
  update recovery_ledger set status = p_status,
    recovered_amount = case when p_status in ('recovered','in_progress') then coalesce(round(p_amount, 2), recovered_amount) else null end,
    recovered_at = case when p_status = 'recovered' then v_date else null end,
    evidence = case when p_status = 'recovered' then jsonb_build_object('source', 'manual', 'recovered', round(p_amount, 2), 'payment_date', v_date) else evidence end,
    skip_reason = case when p_status = 'in_progress' then null else skip_reason end,
    updated_at = now()
  where id = p_line;
  insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by)
  values (p_line, l.org_id, l.status, p_status, round(p_amount, 2), 'manual', auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), l.org_id, 'recovery_status_' || p_status, 'recovery_ledger', p_line);
end $function$;

-- Daily: identified denial lines past their appeal deadline become Not pursued with the reason. Lines proven paid by an 835 later still move to recovered.
create or replace function public.recovery_skip_past_deadline() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select l.id, l.org_id, public.recovery_line_deadline(l.id) dl from recovery_ledger l
            where l.status = 'identified' and l.kind = 'denial' for update of l loop
    if r.dl is not null and r.dl < current_date then
      update recovery_ledger set status = 'not_pursued', skip_reason = 'Past payer appeal deadline (' || to_char(r.dl, 'DD Mon YYYY') || ')', updated_at = now() where id = r.id;
      insert into recovery_events (ledger_id, org_id, from_status, to_status, source) values (r.id, r.org_id, 'identified', 'not_pursued', 'deadline');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.recovery_skip_past_deadline() from public, anon, authenticated;
grant execute on function public.recovery_skip_past_deadline() to service_role;

-- Practice/staff view of limits plus per-line flags (no amounts beyond what recovery_list already shows).
create or replace function public.recovery_limits_view(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare lim recovery_limits; v_min numeric;
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  select * into lim from recovery_limits where org_id = p_org;
  v_min := coalesce(lim.min_line_usd, 25);
  return jsonb_build_object('min_line_usd', v_min, 'max_lines_month', lim.max_lines_month, 'fee_pct', lim.fee_pct,
    'worked_this_month', public.recovery_worked_this_month(p_org),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'deadline', public.recovery_line_deadline(l.id),
        'below_min', l.identified_amount < v_min, 'skip_reason', l.skip_reason))
      from recovery_ledger l where l.org_id = p_org), '[]'));
end $$;
revoke all on function public.recovery_limits_view(uuid) from public, anon;
grant execute on function public.recovery_limits_view(uuid) to authenticated;

create or replace function public.admin_set_recovery_limits(p_org uuid, p_min numeric, p_cap integer, p_fee numeric, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Please record a reason'; end if;
  if p_min is not null and p_min < 0 then raise exception 'Minimum cannot be negative'; end if;
  if p_cap is not null and p_cap < 1 then raise exception 'Monthly limit must be at least 1'; end if;
  if p_fee is not null and (p_fee < 0 or p_fee > 100) then raise exception 'Fee must be between 0 and 100 percent'; end if;
  if not exists (select 1 from organizations where id = p_org) then raise exception 'Practice not found'; end if;
  insert into recovery_limits (org_id, min_line_usd, max_lines_month, fee_pct, reason, set_by, set_at)
  values (p_org, round(p_min, 2), p_cap, round(p_fee, 2), btrim(p_reason), auth.uid(), now())
  on conflict (org_id) do update set min_line_usd = excluded.min_line_usd, max_lines_month = excluded.max_lines_month,
    fee_pct = excluded.fee_pct, reason = excluded.reason, set_by = excluded.set_by, set_at = excluded.set_at;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org, 'recovery_limits_set', 'recovery_limits', p_org);
end $$;
revoke all on function public.admin_set_recovery_limits(uuid, numeric, integer, numeric, text) from public, anon;
grant execute on function public.admin_set_recovery_limits(uuid, numeric, integer, numeric, text) to authenticated;