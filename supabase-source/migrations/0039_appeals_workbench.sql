create table public.appeals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  denial_id uuid not null unique references public.denials(id) on delete cascade,
  letter_category text not null check (letter_category in ('medical_necessity','bundling_modifier','timely_filing','missing_info','authorization')),
  status text not null default 'draft' check (status in ('draft','sent','pending','won','partly_won','lost')),
  letter_text text,
  letter_ai boolean not null default false,
  letter_checked_at timestamptz,
  sent_at date,
  pending_at date,
  closed_at date,
  recovered_amount numeric(12,2) check (recovered_amount is null or recovered_amount >= 0),
  attachments jsonb not null default '[]'::jsonb,
  reminded_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.appeals.letter_text is 'Letter wording with {{PLACEHOLDERS}} only; never patient details or numbers.';
create index appeals_org_idx on public.appeals (org_id, status);

create table public.appeal_status_events (
  id bigint generated always as identity primary key,
  appeal_id uuid not null references public.appeals(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  from_status text,
  to_status text not null,
  status_date date,
  recovered_amount numeric(12,2),
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index appeal_status_events_appeal_idx on public.appeal_status_events (appeal_id);

grant select on public.appeals, public.appeal_status_events to authenticated;
grant all on public.appeals, public.appeal_status_events to service_role;
alter table public.appeals enable row level security;
alter table public.appeal_status_events enable row level security;
create policy "appeals read" on public.appeals for select to authenticated using (public.can_manage_actions(org_id));
create policy "appeal events read" on public.appeal_status_events for select to authenticated using (public.can_manage_actions(org_id));

create or replace function public.appeal_letter_category(p_denial_category text) returns text
language sql immutable set search_path = public as $$
  select case p_denial_category
    when 'medical_necessity' then 'medical_necessity'
    when 'coding_bundling' then 'bundling_modifier'
    when 'timely_filing' then 'timely_filing'
    when 'missing_info' then 'missing_info'
    when 'eligibility' then 'missing_info'
    when 'prior_auth' then 'authorization'
    else null end
$$;

create or replace function public.appeal_default_attachments(p_letter text) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_array(
    jsonb_build_object('key','denial_notice','label','Denial notice / EOB','done',false),
    jsonb_build_object('key','claim_copy','label','Copy of the claim','done',false)) ||
  case p_letter
    when 'medical_necessity' then jsonb_build_array(
      jsonb_build_object('key','chart_notes','label','Chart notes for the date of service','done',false),
      jsonb_build_object('key','policy_ref','label','Coverage policy (LCD/NCD) reference','done',false),
      jsonb_build_object('key','provider_letter','label','Provider statement of medical necessity','done',false))
    when 'bundling_modifier' then jsonb_build_array(
      jsonb_build_object('key','chart_notes','label','Chart notes showing a separate service','done',false),
      jsonb_build_object('key','modifier_support','label','Modifier / NCCI documentation','done',false))
    when 'timely_filing' then jsonb_build_array(
      jsonb_build_object('key','submission_proof','label','Proof of timely submission (clearinghouse acceptance report)','done',false),
      jsonb_build_object('key','submission_history','label','Original submission history','done',false))
    when 'missing_info' then jsonb_build_array(
      jsonb_build_object('key','requested_info','label','Requested information / corrected claim','done',false),
      jsonb_build_object('key','eligibility','label','Eligibility verification','done',false))
    when 'authorization' then jsonb_build_array(
      jsonb_build_object('key','auth_record','label','Authorization approval or reference','done',false),
      jsonb_build_object('key','retro_auth','label','Retro-authorization request (if no auth on file)','done',false))
    else '[]'::jsonb end
$$;

create or replace function public.appeal_group_rates(p_org uuid)
returns table (payer_id uuid, carc text, category text, closed int, overturned int, rate numeric)
language sql stable security definer set search_path = public as $$
  select d.payer_id, d.carc, coalesce(d.category, 'other'), count(*)::int,
         (count(*) filter (where a.status in ('won','partly_won')))::int,
         round((count(*) filter (where a.status in ('won','partly_won')))::numeric / count(*), 4)
  from appeals a join denials d on d.id = a.denial_id
  where a.org_id = p_org and a.status in ('won','partly_won','lost')
  group by 1, 2, 3
$$;

create or replace function public.appeal_workbench(p_org uuid)
returns table (denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[],
  category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis int, appeal_deadline date,
  days_left int, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date,
  recovered_amount numeric, attachments jsonb, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
  base as (
    select d.id, a.id aid, a.status ast, coalesce(a.letter_category, appeal_letter_category(d.category)) lc, coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      line_expected_allowed(p_org, d.payer_id, cl.cpt, cl.units, cl.charge) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or (appeal_letter_category(d.category) is not null
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl, b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at
  from base b order by b.dl nulls last, b.amt desc;
end $$;

create or replace function public.appeal_start(p_denial uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_cat text; v_id uuid;
begin
  select org_id, appeal_letter_category(category) into v_org, v_cat from denials where id = p_denial;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  if v_cat is null then raise exception 'No letter template for this denial category'; end if;
  select id into v_id from appeals where denial_id = p_denial;
  if v_id is not null then return v_id; end if;
  insert into appeals (org_id, denial_id, letter_category, attachments, created_by)
  values (v_org, p_denial, v_cat, appeal_default_attachments(v_cat), auth.uid()) returning id into v_id;
  insert into appeal_status_events (appeal_id, org_id, from_status, to_status, status_date, changed_by)
  values (v_id, v_org, null, 'draft', current_date, auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'appeal_created', 'appeals', v_id);
  return v_id;
end $$;

create or replace function public.appeal_save_letter(p_appeal uuid, p_text text, p_ai boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from appeals where id = p_appeal;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  if p_text is null or length(p_text) < 200 or length(p_text) > 8000 then raise exception 'Letter text is not valid'; end if;
  if regexp_replace(p_text, '\{\{[A-Z_]+\}\}', '', 'g') ~ '[0-9]' then raise exception 'Letter wording may not contain numbers'; end if;
  update appeals set letter_text = p_text, letter_ai = coalesce(p_ai, false), letter_checked_at = now(), updated_at = now() where id = p_appeal;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'appeal_letter_saved', 'appeals', p_appeal);
end $$;

create or replace function public.appeal_set_status(p_appeal uuid, p_status text, p_date date, p_recovered numeric) returns void
language plpgsql security definer set search_path = public as $$
declare a appeals; v_amt numeric; v_ok boolean; v_date date := coalesce(p_date, current_date);
begin
  select * into a from appeals where id = p_appeal for update;
  if a.id is null or not public.can_manage_actions(a.org_id) then raise exception 'Not allowed'; end if;
  v_ok := (a.status = 'draft' and p_status = 'sent')
       or (a.status = 'sent' and p_status in ('pending','won','partly_won','lost'))
       or (a.status = 'pending' and p_status in ('won','partly_won','lost'))
       or (a.status in ('won','partly_won','lost') and p_status = 'pending');
  if not v_ok then raise exception 'This status change is not allowed'; end if;
  if v_date > current_date then raise exception 'The date cannot be in the future'; end if;
  if p_status = 'sent' and a.letter_text is null then raise exception 'Generate the letter before marking it sent'; end if;
  if p_status <> 'sent' and a.sent_at is not null and v_date < a.sent_at then raise exception 'The date cannot be before the sent date'; end if;
  select coalesce(d.denied_amount, cl.charge) into v_amt from denials d join claim_lines cl on cl.id = d.claim_line_id where d.id = a.denial_id;
  if p_status = 'won' and (p_recovered is null or p_recovered <= 0 or p_recovered > v_amt) then
    raise exception 'Enter the recovered amount (more than $0 and no more than the denied amount)'; end if;
  if p_status = 'partly_won' and (p_recovered is null or p_recovered <= 0 or p_recovered >= v_amt) then
    raise exception 'A partly won appeal recovers more than $0 and less than the denied amount'; end if;
  if p_status = 'lost' and coalesce(p_recovered, 0) <> 0 then raise exception 'A lost appeal recovers $0'; end if;
  update appeals set status = p_status,
    sent_at = case when p_status = 'sent' then v_date else sent_at end,
    pending_at = case when p_status = 'pending' then v_date else pending_at end,
    closed_at = case when p_status in ('won','partly_won','lost') then v_date else null end,
    recovered_amount = case when p_status in ('won','partly_won') then round(p_recovered, 2) when p_status = 'lost' then 0 else null end,
    updated_at = now()
  where id = p_appeal;
  insert into appeal_status_events (appeal_id, org_id, from_status, to_status, status_date, recovered_amount, changed_by)
  values (p_appeal, a.org_id, a.status, p_status, v_date, case when p_status in ('won','partly_won','lost') then coalesce(round(p_recovered, 2), 0) end, auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), a.org_id, 'appeal_status_' || p_status, 'appeals', p_appeal);
end $$;

create or replace function public.appeal_set_attachment(p_appeal uuid, p_key text, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from appeals where id = p_appeal;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  update appeals set attachments = (select jsonb_agg(case when e->>'key' = p_key then jsonb_set(e, '{done}', to_jsonb(coalesce(p_done, false))) else e end)
                                    from jsonb_array_elements(attachments) e), updated_at = now()
  where id = p_appeal and exists (select 1 from jsonb_array_elements(attachments) e where e->>'key' = p_key);
  if not found then raise exception 'Unknown checklist item'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'appeal_checklist_updated', 'appeals', p_appeal);
end $$;

create or replace function public.appeal_letter_source(p_appeal uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a appeals; v jsonb;
begin
  select * into a from appeals where id = p_appeal;
  if a.id is null or not (public.can_manage_actions(a.org_id) and public.can_see_phi(a.org_id)) then raise exception 'Not allowed'; end if;
  select jsonb_build_object('appeal_id', a.id, 'org_id', a.org_id, 'letter_category', a.letter_category, 'letter_text', a.letter_text,
    'practice', o.name, 'group_npi', o.group_npi, 'provider', pr.full_name, 'provider_npi', pr.npi, 'payer', coalesce(py.name, 'Unknown payer'),
    'claim_number', c.claim_number, 'dos', c.dos, 'submitted', c.claim_created, 'cpt', cl.cpt, 'modifiers', array_to_string(cl.modifiers, ','),
    'icd10', array_to_string(cl.icd10, ', '), 'units', cl.units, 'charge', cl.charge, 'denied_amount', coalesce(d.denied_amount, cl.charge),
    'carc', d.carc, 'rarc', array_to_string(d.rarc, ', '), 'denial_date', d.denial_date, 'appeal_deadline', d.appeal_deadline,
    'patient_name_enc', case when c.patient_name_enc is null then null else '\x' || encode(c.patient_name_enc, 'hex') end,
    'patient_account_enc', case when c.patient_account_enc is null then null else '\x' || encode(c.patient_account_enc, 'hex') end,
    'phi_key_id', c.phi_key_id)
  into v
  from denials d join claim_lines cl on cl.id = d.claim_line_id join claims c on c.id = cl.claim_id
  join organizations o on o.id = a.org_id left join providers pr on pr.id = c.provider_id left join payers py on py.id = d.payer_id
  where d.id = a.denial_id;
  return v;
end $$;

create or replace function public.appeal_status_export(p_org uuid)
returns table (claim_ref text, payer text, carc text, category text, letter text, amount numeric, status text,
  appeal_deadline date, sent_at date, pending_at date, closed_at date, recovered_amount numeric, checklist_done text)
language plpgsql security definer set search_path = public as $$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org, 'export_appeal_statuses', 'organizations', p_org);
  return query
  select case when c.claim_number is null then null else '••' || right(c.claim_number, 4) end, coalesce(py.name, 'Unknown payer'), d.carc,
    coalesce(d.category, 'other'), a.letter_category, coalesce(d.denied_amount, cl.charge), a.status, d.appeal_deadline, a.sent_at, a.pending_at,
    a.closed_at, a.recovered_amount,
    (select count(*) filter (where (e->>'done')::boolean) || ' of ' || count(*) from jsonb_array_elements(a.attachments) e)
  from appeals a join denials d on d.id = a.denial_id join claim_lines cl on cl.id = d.claim_line_id join claims c on c.id = cl.claim_id
  left join payers py on py.id = d.payer_id
  where a.org_id = p_org order by d.appeal_deadline nulls last;
end $$;

create or replace function public.appeal_due_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select a.org_id, count(*) cnt, array_agg(a.id) ids from appeals a join denials d on d.id = a.denial_id
           where a.status in ('draft','sent','pending') and a.reminded_at is null
             and d.appeal_deadline between current_date and current_date + 7
           group by a.org_id loop
    perform public.queue_email(r.org_id, 'appeal_deadline', jsonb_build_object('path', '/app/appeals', 'count', r.cnt),
      'appeal_deadline:' || r.org_id || ':' || current_date);
    update appeals set reminded_at = now() where id = any(r.ids);
    n := n + r.cnt;
  end loop;
  return n;
end $$;

revoke all on function public.appeal_group_rates(uuid) from public, anon, authenticated;
revoke all on function public.appeal_due_reminders() from public, anon, authenticated;
grant execute on function public.appeal_group_rates(uuid), public.appeal_due_reminders() to service_role;
revoke all on function public.appeal_workbench(uuid), public.appeal_start(uuid), public.appeal_save_letter(uuid, text, boolean),
  public.appeal_set_status(uuid, text, date, numeric), public.appeal_set_attachment(uuid, text, boolean),
  public.appeal_letter_source(uuid), public.appeal_status_export(uuid) from public, anon;
grant execute on function public.appeal_workbench(uuid), public.appeal_start(uuid), public.appeal_save_letter(uuid, text, boolean),
  public.appeal_set_status(uuid, text, date, numeric), public.appeal_set_attachment(uuid, text, boolean),
  public.appeal_letter_source(uuid), public.appeal_status_export(uuid) to authenticated, service_role;

create or replace function public.engine_denials(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $function$
declare
  x record; r record;
  v_hi numeric := get_setting('denials.high_rate_pct', 10);
  v_med numeric := get_setting('denials.medium_rate_pct', 5);
  v_min numeric := get_setting('denials.min_lines', 50);
  v_over numeric := get_setting('denials.overturn_rate', 0.5);
  v_red numeric := get_setting('denials.preventable_reduction', 0.5);
  v_payers jsonb := '[]'; v_reasons jsonb; v_trend jsonb;
  v_rl numeric; v_rd numeric; v_recov numeric; v_prev numeric; v_prev_share numeric; v_tf int; v_tf_usd numeric;
  v_min_closed numeric := get_setting('appeals.min_closed_for_rate', 20); v_groups int; v_basis int := 0;
begin
  select * into x from _run_ctx(p_run);
  for r in
    select coalesce(py.name, 'Unknown payer') as payer, count(*) as lines, count(*) filter (where l.denied) as dl,
           sum(l.charge) as billed, coalesce(sum(l.charge) filter (where l.denied), 0) as dusd
    from v_audit_lines l left join payers py on py.id = l.payer_id
    where l.org_id = x.org and l.dos between x.d_start and x.d_end
    group by 1 order by 1
  loop
    v_rl := round(100.0 * r.dl / r.lines, 2);
    v_rd := round(100.0 * r.dusd / nullif(r.billed, 0), 2);
    v_payers := v_payers || jsonb_build_object('payer', r.payer, 'lines', r.lines, 'denied_lines', r.dl,
      'denial_rate_lines_pct', v_rl, 'billed_usd', r.billed, 'denied_usd', r.dusd, 'denial_rate_dollars_pct', v_rd);
    if r.lines >= v_min and v_rl > v_med then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'denials', 'denial_rate',
        format('%s denial rate is %s%%', r.payer, v_rl),
        format('%s of %s lines were denied (%s%% of billed dollars). Target: under %s%%.', r.dl, r.lines, v_rd, v_med),
        'lost_revenue', (case when v_rl > v_hi then 'high' else 'medium' end)::severity, 0,
        jsonb_build_object('rule', '8.1 denial rate by payer', 'payer', r.payer, 'lines', r.lines,
                           'denied_lines', r.dl, 'thresholds', jsonb_build_object('high', v_hi, 'medium', v_med)));
    end if;
  end loop;
  create temp table if not exists _den (line_id uuid, category text, charge numeric, expected numeric,
                                        appeal_deadline date, dos date, payer_id uuid, carc text) on commit drop;
  truncate _den;
  insert into _den
  select l.line_id, coalesce(l.denial_category, 'other'), l.charge,
         line_expected_allowed(x.org, l.payer_id, l.cpt, l.units, l.charge), l.appeal_deadline, l.dos, l.payer_id, l.denial_carc
  from v_audit_lines l where l.org_id = x.org and l.denied and l.dos between x.d_start and x.d_end;
  select coalesce(jsonb_agg(t order by t.billed_usd desc), '[]') into v_reasons from (
    select category, count(*) as lines, sum(charge) as billed_usd, round(sum(expected), 2) as expected_usd
    from _den group by category order by sum(charge) desc limit 10) t;
  select coalesce(jsonb_agg(t order by t.month), '[]') into v_trend from (
    select to_char(date_trunc('month', dos), 'YYYY-MM') as month, count(*) as denied_lines, sum(charge) as denied_usd
    from _den group by 1) t;
  select round(100.0 * count(*) filter (where category in ('eligibility','prior_auth','coding_bundling','missing_info',
            'duplicate','timely_filing','credentialing','medical_necessity')) / nullif(count(*), 0), 1)
    into v_prev_share from _den;
  select count(*) into v_groups from appeal_group_rates(x.org) g where g.closed >= v_min_closed;
  if v_groups = 0 then
    select coalesce(sum(expected), 0) * v_over into v_recov from _den
     where category <> 'timely_filing' and (appeal_deadline is null or appeal_deadline >= current_date);
  else
    select coalesce(sum(d.expected * coalesce(g.rate, v_over)), 0) into v_recov
    from _den d left join appeal_group_rates(x.org) g on g.closed >= v_min_closed and g.payer_id is not distinct from d.payer_id
      and g.carc is not distinct from d.carc and g.category = d.category
    where d.category <> 'timely_filing' and (d.appeal_deadline is null or d.appeal_deadline >= current_date);
    select coalesce(sum(g.closed), 0) into v_basis from appeal_group_rates(x.org) g
    where g.closed >= v_min_closed and exists (select 1 from _den d where d.category <> 'timely_filing'
      and (d.appeal_deadline is null or d.appeal_deadline >= current_date) and g.payer_id is not distinct from d.payer_id
      and g.carc is not distinct from d.carc and g.category = d.category);
  end if;
  select coalesce(sum(expected), 0) * x.ann * v_red into v_prev from _den
   where category in ('eligibility','prior_auth','missing_info','duplicate','credentialing','medical_necessity');
  select count(*), coalesce(sum(expected), 0) into v_tf, v_tf_usd from _den where category = 'timely_filing';
  if v_recov > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'denials', 'recoverable', 'Denied claims you can still appeal',
      case when v_basis > 0 then format('Denials still inside the appeal window. Estimate based on %s past appeals at this practice; other denials use the %s%% default overturn rate.', v_basis, round(v_over * 100))
           else format('Denials still inside the appeal window. Estimate = expected payment x %s%% historical overturn rate.', round(v_over * 100)) end,
      'lost_revenue', 'high', round(v_recov, 2),
      jsonb_build_object('rule', '8.1 recoverable = appealable denied $ x overturn rate', 'overturn_rate', v_over) ||
      case when v_basis > 0 then jsonb_build_object('appeal_basis', v_basis) else '{}'::jsonb end || jsonb_build_object(
        'line_ids', (select jsonb_agg(line_id) from (select line_id from _den where category <> 'timely_filing'
                     and (appeal_deadline is null or appeal_deadline >= current_date) limit 500) s)));
  end if;
  for r in select category, count(*) n, sum(expected) usd from _den
           where category in ('eligibility','prior_auth','missing_info','duplicate','credentialing','medical_necessity')
           group by 1 order by 3 desc loop
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'denials', r.category,
      format('Preventable %s denials', replace(r.category, '_', ' ')),
      format('%s lines denied for %s. Fixing the front-end or billing step can prevent these.', r.n, replace(r.category, '_', ' ')),
      'lost_revenue', 'medium', round(r.usd * x.ann * v_red, 2),
      jsonb_build_object('rule', '8.1 preventable category (annualized x reduction assumption)', 'lines', r.n,
                         'reduction_assumption', v_red));
  end loop;
  if v_tf > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'denials', 'timely_filing', format('%s timely filing denials', v_tf),
      'Claims denied because they were filed too late. These cannot be recovered.',
      'lost_revenue', 'high', round(v_tf_usd * x.ann, 2),
      jsonb_build_object('rule', '8.1 any timely filing denial = high', 'lines', v_tf));
  end if;
  return jsonb_build_object('by_payer', v_payers, 'top_reasons', v_reasons, 'trend', v_trend,
    'preventable_share_pct', v_prev_share, 'recoverable_usd', round(v_recov, 2),
    'preventable_future_usd', round(v_prev, 2), 'timely_filing_lines', v_tf) ||
    case when v_basis > 0 then jsonb_build_object('recoverable_appeal_basis', v_basis) else '{}'::jsonb end;
end $function$;