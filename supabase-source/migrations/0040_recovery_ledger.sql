-- Recovery ledger: tracks money identified by audits through to recovery, with 835 payment evidence.
-- Reads audit findings and remits only; never changes engine SQL, findings or published reports.

create table public.recovery_ledger (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid references public.audit_runs(id) on delete set null,
  finding_id uuid references public.findings(id) on delete set null,
  claim_line_id uuid references public.claim_lines(id) on delete set null,
  source_key text not null,
  engine text not null,
  category text not null,
  kind text not null default 'other' check (kind in ('denial','underpayment','other')),
  title text not null,
  identified_amount numeric(12,2) not null check (identified_amount >= 0),
  target_amount numeric(12,2),
  baseline_paid numeric(12,2) not null default 0,
  baseline_check_date date,
  status text not null default 'identified' check (status in ('identified','in_progress','recovered','written_off','not_pursued')),
  owner text check (owner is null or length(owner) <= 120),
  notes text check (notes is null or length(notes) <= 2000),
  recovered_amount numeric(12,2),
  evidence jsonb,
  identified_at date not null default current_date,
  recovered_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, source_key)
);
create index recovery_ledger_line_idx on public.recovery_ledger (claim_line_id) where claim_line_id is not null;
create index recovery_ledger_org_idx on public.recovery_ledger (org_id, status);

create table public.recovery_events (
  id bigserial primary key,
  ledger_id uuid not null references public.recovery_ledger(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  from_status text,
  to_status text not null,
  amount numeric(12,2),
  source text not null check (source in ('manual','835','sync')),
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index recovery_events_ledger_idx on public.recovery_events (ledger_id);

grant select on public.recovery_ledger to authenticated;
grant all on public.recovery_ledger to service_role;
grant select on public.recovery_events to authenticated;
grant all on public.recovery_events to service_role;
grant usage, select on sequence public.recovery_events_id_seq to service_role;

alter table public.recovery_ledger enable row level security;
alter table public.recovery_events enable row level security;

-- practice_owner/practice_member of the org, assigned coders and admins (can_manage_actions); sales: none. Writes only via functions below.
create policy "Ledger readable by practice and assigned staff" on public.recovery_ledger
  for select to authenticated using (public.can_manage_actions(org_id));
create policy "Ledger events readable by practice and assigned staff" on public.recovery_events
  for select to authenticated using (public.can_manage_actions(org_id));

-- Build ledger lines from a run's findings. Denial and underpayment findings expand to one line per claim line.
create or replace function public.recovery_sync_run(p_run uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_org uuid; n int := 0; k int;
begin
  select org_id into v_org from audit_runs where id = p_run;
  if v_org is null then return 0; end if;
  if auth.uid() is not null and not public.is_admin() then raise exception 'Not allowed'; end if;

  -- recoverable denials: identified = expected payment x the overturn rate the finding used; target = expected payment
  insert into recovery_ledger (org_id, run_id, finding_id, claim_line_id, source_key, engine, category, kind, title,
    identified_amount, target_amount, baseline_paid, baseline_check_date)
  select v_org, p_run, f.id, cl.id, 'denial:' || cl.id, 'denials', coalesce(d.category, 'other'), 'denial',
    'Denied line ' || cl.cpt,
    round(e.exp * coalesce((f.evidence->>'overturn_rate')::numeric, 0.5), 2), round(e.exp, 2),
    coalesce(rm.paid, 0), rm.check_date
  from findings f
  cross join lateral jsonb_array_elements_text(coalesce(f.evidence->'line_ids', '[]'::jsonb)) li(id)
  join claim_lines cl on cl.id = li.id::uuid and cl.org_id = v_org
  join claims c on c.id = cl.claim_id
  left join denials d on d.claim_line_id = cl.id
  left join remits rm on rm.claim_line_id = cl.id
  cross join lateral (select line_expected_allowed(v_org, c.payer_id, cl.cpt, cl.units, cl.charge) exp) e
  where f.run_id = p_run and f.engine = 'denials' and f.category = 'recoverable' and coalesce(f.status, 'open') <> 'rejected'
    and coalesce(e.exp, 0) > 0
  on conflict (org_id, source_key) do nothing;
  get diagnostics k = row_count; n := n + k;

  -- underpayments: identified = expected - allowed on that line (period dollars, not annualized)
  insert into recovery_ledger (org_id, run_id, finding_id, claim_line_id, source_key, engine, category, kind, title,
    identified_amount, target_amount, baseline_paid, baseline_check_date)
  select v_org, p_run, f.id, cl.id, 'underpay:' || cl.id, 'underpayment', f.category, 'underpayment',
    'Underpaid line ' || cl.cpt,
    round((ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0), 2), round((ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0), 2),
    coalesce(rm.paid, 0), rm.check_date
  from findings f
  cross join lateral jsonb_array_elements(coalesce(f.evidence->'line_detail', '[]'::jsonb)) ld
  join claim_lines cl on cl.id = (ld->>'id')::uuid and cl.org_id = v_org
  left join remits rm on rm.claim_line_id = cl.id
  where f.run_id = p_run and f.engine = 'underpayment' and coalesce(f.status, 'open') <> 'rejected'
    and (ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0) > 0
  on conflict (org_id, source_key) do nothing;
  get diagnostics k = row_count; n := n + k;

  -- every other money finding (lost revenue / under-coding): one line, tracked manually
  insert into recovery_ledger (org_id, run_id, finding_id, source_key, engine, category, kind, title, identified_amount)
  select v_org, p_run, f.id, 'finding:' || p_run || ':' || f.engine || ':' || f.category || ':' || md5(f.title),
    f.engine, f.category, 'other', f.title, round(f.dollar_impact, 2)
  from findings f
  where f.run_id = p_run and coalesce(f.dollar_impact, 0) > 0 and f.direction in ('lost_revenue','undercode')
    and coalesce(f.status, 'open') <> 'rejected'
    and not (f.engine = 'denials' and f.category = 'recoverable') and f.engine <> 'underpayment'
  on conflict (org_id, source_key) do nothing;
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;

-- Lines appear when a report is published.
create or replace function public.recovery_on_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published_at is not null and new.unpublished_at is null and new.run_id is not null then
    perform public.recovery_sync_run(new.run_id);
  end if;
  return new;
end $$;
create trigger recovery_on_report after insert or update of published_at on public.reports
  for each row execute function public.recovery_on_report();

-- A later 835 payment on a ledger claim line: full payment -> recovered, partial -> in progress. Evidence = paid, check/EFT, date.
create or replace function public.recovery_match_remit() returns trigger
language plpgsql security definer set search_path = public as $$
declare l recovery_ledger; v_add numeric; v_new text; v_pct numeric := get_setting('recovery.full_payment_pct', 95);
begin
  if new.claim_line_id is null or new.check_date is null or coalesce(new.paid, 0) <= 0 then return new; end if;
  for l in select * from recovery_ledger where claim_line_id = new.claim_line_id and kind in ('denial','underpayment')
           and status in ('identified','in_progress') for update loop
    continue when l.baseline_check_date is not null and new.check_date <= l.baseline_check_date;
    v_add := round(new.paid - l.baseline_paid, 2);
    continue when v_add <= 0;
    v_new := case when v_add >= coalesce(l.target_amount, l.identified_amount) * v_pct / 100 then 'recovered' else 'in_progress' end;
    update recovery_ledger set status = v_new, recovered_amount = v_add,
      recovered_at = case when v_new = 'recovered' then new.check_date else null end,
      evidence = jsonb_build_object('source', '835', 'paid', new.paid, 'recovered', v_add, 'check_number', new.check_number,
        'payment_date', new.check_date, 'remit_id', new.id, 'file_id', new.source_file_id),
      updated_at = now()
    where id = l.id;
    insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source)
    values (l.id, l.org_id, l.status, v_new, v_add, '835');
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (null, l.org_id, 'recovery_auto_' || v_new, 'recovery_ledger', l.id);
  end loop;
  return new;
end $$;
create trigger recovery_match_remit after insert or update of paid, check_date, check_number on public.remits
  for each row execute function public.recovery_match_remit();

-- Manual status change (audit-logged).
create or replace function public.recovery_set_status(p_line uuid, p_status text, p_amount numeric, p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare l recovery_ledger; v_ok boolean; v_date date := coalesce(p_date, current_date);
begin
  select * into l from recovery_ledger where id = p_line for update;
  if l.id is null or not public.can_manage_actions(l.org_id) then raise exception 'Not allowed'; end if;
  v_ok := (l.status = 'identified' and p_status in ('in_progress','recovered','written_off','not_pursued'))
       or (l.status = 'in_progress' and p_status in ('identified','recovered','written_off','not_pursued'))
       or (l.status in ('recovered','written_off','not_pursued') and p_status = 'in_progress');
  if not v_ok then raise exception 'This status change is not allowed'; end if;
  if v_date > current_date then raise exception 'The date cannot be in the future'; end if;
  if p_status = 'recovered' and (p_amount is null or p_amount <= 0) then raise exception 'Enter the recovered amount (more than $0)'; end if;
  if p_status = 'in_progress' and p_amount is not null and p_amount < 0 then raise exception 'The amount cannot be negative'; end if;
  update recovery_ledger set status = p_status,
    recovered_amount = case when p_status in ('recovered','in_progress') then coalesce(round(p_amount, 2), recovered_amount)
                            else null end,
    recovered_at = case when p_status = 'recovered' then v_date else null end,
    evidence = case when p_status = 'recovered' then jsonb_build_object('source', 'manual', 'recovered', round(p_amount, 2), 'payment_date', v_date)
                    else evidence end,
    updated_at = now()
  where id = p_line;
  insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by)
  values (p_line, l.org_id, l.status, p_status, round(p_amount, 2), 'manual', auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), l.org_id, 'recovery_status_' || p_status, 'recovery_ledger', p_line);
end $$;

create or replace function public.recovery_update(p_line uuid, p_owner text, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from recovery_ledger where id = p_line;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  update recovery_ledger set owner = nullif(trim(left(p_owner, 120)), ''), notes = nullif(trim(left(p_notes, 2000)), ''), updated_at = now()
  where id = p_line;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'recovery_edit', 'recovery_ledger', p_line);
end $$;

-- Ledger rows for screens and CSV: claim numbers masked, no patient data.
create or replace function public.recovery_list(p_org uuid)
returns table (id uuid, status text, kind text, engine text, category text, title text, claim_ref text, cpt text, payer text,
  identified_amount numeric, target_amount numeric, recovered_amount numeric, identified_at date, recovered_at date,
  check_number text, payment_date date, evidence_source text, owner text, notes text, run_id uuid, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  select l.id, l.status, l.kind, l.engine, l.category, l.title,
    case when c.claim_number is null then null else '••' || right(c.claim_number, 4) end, cl.cpt, py.name,
    l.identified_amount, l.target_amount, l.recovered_amount, l.identified_at, l.recovered_at,
    l.evidence->>'check_number', (l.evidence->>'payment_date')::date, l.evidence->>'source', l.owner, l.notes, l.run_id, l.updated_at
  from recovery_ledger l
  left join claim_lines cl on cl.id = l.claim_line_id
  left join claims c on c.id = cl.claim_id
  left join payers py on py.id = c.payer_id
  where l.org_id = p_org
  order by case l.status when 'in_progress' then 0 when 'identified' then 1 else 2 end, l.identified_amount desc;
end $$;

create or replace function public._recovery_stats(p_orgs uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with l as (select * from recovery_ledger where org_id = any(p_orgs))
  select jsonb_build_object(
    'lines', (select count(*) from l),
    'identified', (select coalesce(sum(identified_amount), 0) from l),
    'recovered', (select coalesce(sum(recovered_amount), 0) from l where status = 'recovered'),
    'in_progress_paid', (select coalesce(sum(recovered_amount), 0) from l where status = 'in_progress'),
    'open', (select coalesce(sum(identified_amount), 0) from l where status in ('identified','in_progress')),
    'written_off', (select coalesce(sum(identified_amount), 0) from l where status = 'written_off'),
    'not_pursued', (select coalesce(sum(identified_amount), 0) from l where status = 'not_pursued'),
    'recovered_lines', (select count(*) from l where status = 'recovered'),
    'recovered_pct', (select round(100 * coalesce(sum(recovered_amount) filter (where status = 'recovered'), 0) / nullif(sum(identified_amount), 0), 1) from l),
    'avg_days', (select round(avg(greatest(recovered_at - identified_at, 0)), 1) from l where status = 'recovered' and recovered_at is not null),
    'by_month', (select coalesce(jsonb_agg(m order by m.month), '[]') from (
        select mo as month,
          coalesce(sum(identified_amount) filter (where to_char(identified_at, 'YYYY-MM') = mo), 0) identified,
          coalesce(sum(recovered_amount) filter (where status = 'recovered' and to_char(recovered_at, 'YYYY-MM') = mo), 0) recovered,
          coalesce(sum(identified_amount) filter (where status in ('identified','in_progress') and to_char(identified_at, 'YYYY-MM') = mo), 0) open
        from l, (select distinct to_char(identified_at, 'YYYY-MM') mo from l union select distinct to_char(recovered_at, 'YYYY-MM') from l where recovered_at is not null) ms
        group by mo) m),
    'by_category', (select coalesce(jsonb_agg(c order by c.identified desc), '[]') from (
        select engine, category, count(*) lines, sum(identified_amount) identified,
          coalesce(sum(recovered_amount) filter (where status = 'recovered'), 0) recovered,
          coalesce(sum(identified_amount) filter (where status in ('identified','in_progress')), 0) open
        from l group by engine, category) c))
$$;

create or replace function public.recovery_summary(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return public._recovery_stats(array[p_org]) || jsonb_build_object('practice', (select name from organizations where id = p_org));
end $$;

-- Admin/sales case-study totals across clients: aggregates only, no practice names.
create or replace function public.recovery_admin_totals(p_include_test boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_orgs uuid[];
begin
  if not (public.is_admin() or (public.current_app_role() = 'sales' and public.internal_aal_ok())) then raise exception 'Not allowed'; end if;
  select coalesce(array_agg(id), '{}') into v_orgs from organizations
   where coalesce(is_internal, false) = false and (p_include_test or not is_test);
  return public._recovery_stats(v_orgs) || jsonb_build_object('clients',
    (select count(distinct org_id) from recovery_ledger where org_id = any(v_orgs)),
    'clients_with_recoveries', (select count(distinct org_id) from recovery_ledger where org_id = any(v_orgs) and status = 'recovered'));
end $$;

revoke all on function public.recovery_sync_run(uuid), public.recovery_on_report(), public.recovery_match_remit(),
  public._recovery_stats(uuid[]) from public, anon, authenticated;
grant execute on function public.recovery_sync_run(uuid), public._recovery_stats(uuid[]) to service_role;
revoke all on function public.recovery_set_status(uuid, text, numeric, date), public.recovery_update(uuid, text, text),
  public.recovery_list(uuid), public.recovery_summary(uuid), public.recovery_admin_totals(boolean) from public, anon;
grant execute on function public.recovery_set_status(uuid, text, numeric, date), public.recovery_update(uuid, text, text),
  public.recovery_list(uuid), public.recovery_summary(uuid), public.recovery_admin_totals(boolean) to authenticated, service_role;
