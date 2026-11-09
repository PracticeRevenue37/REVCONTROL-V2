-- Quick Wins on reports, remit-proved appeal recovery, and admin-approved overturn-rate suggestions.
-- Engine SQL, the 13 checks, audit math and every existing RLS policy are unchanged.

-- 1. Quick Wins stored with each report version (additive; existing rows default to empty).
alter table public.reports add column quick_wins jsonb not null default '[]'::jsonb;

-- 2. Free-plan report view keeps quick-win titles + count only (no dollars, no claim detail).
create or replace function public.report_free_view(p jsonb) returns jsonb language sql immutable as $$
  with f as (select t.v, t.o, (t.v->>'direction' = 'compliance' or t.v->>'engine' = 'exclusion') is_comp
             from jsonb_array_elements(coalesce(p->'findings', '[]'::jsonb)) with ordinality t(v, o)),
  r as (select v, o, is_comp, row_number() over (partition by is_comp order by o) rn from f),
  x as (select o, case when is_comp or rn <= 3 then v
                  else jsonb_build_object('id', v->'id', 'title', v->'title', 'dollar_impact', v->'dollar_impact', 'engine', v->'engine',
                                          'direction', v->'direction', 'category', v->'category', 'locked', true) end v from r)
  select jsonb_build_object(
    'plan_locked', true, 'meta', p->'meta', 'headline', p->'headline', 'kpis', coalesce(p->'kpis', '[]'::jsonb),
    'data_quality', p->'data_quality', 'compliance', p->'compliance', 'checks', coalesce(p->'checks', '[]'::jsonb), 'disclaimer', p->'disclaimer',
    'findings', coalesce((select jsonb_agg(v order by o) from x), '[]'::jsonb),
    'quick_wins', jsonb_build_object(
      'count', (select count(*)::int from jsonb_array_elements(coalesce(p->'quick_wins'->'items', '[]'::jsonb))),
      'items', coalesce((select jsonb_agg(jsonb_build_object('title', w->>'title', 'category', w->>'category'))
                         from jsonb_array_elements(coalesce(p->'quick_wins'->'items', '[]'::jsonb)) w), '[]'::jsonb)),
    'action_plan', '[]'::jsonb, 'scorecards', '[]'::jsonb,
    'revenue_cycle', jsonb_build_object('status', 'locked', 'ar_as_of', null, 'total_ar', null, 'ar_buckets', '[]'::jsonb, 'ar_by_payer', '[]'::jsonb, 'collections_trend', '[]'::jsonb),
    'denials', jsonb_build_object('status', 'locked', 'by_payer', '[]'::jsonb, 'top_reasons', '[]'::jsonb, 'trend', '[]'::jsonb, 'preventable_share_pct', null, 'recoverable_usd', null, 'timely_filing_lines', null),
    'underpayments', jsonb_build_object('lines', null, 'period_usd', null, 'annualized_usd', null, 'by_payer', '[]'::jsonb, 'by_cpt', '[]'::jsonb, 'payers_without_contract', '[]'::jsonb, 'note', null),
    'coding', jsonb_build_object('em', '[]'::jsonb, 'mod25', '[]'::jsonb, 'mod25_practice_pct', null, 'mod25_threshold_pct', null, 'mod59', '[]'::jsonb, 'global_period_lines', null, 'note', null),
    'bundling', jsonb_build_object('status', 'locked', 'ptp_pairs_without_modifier', null, 'bundling_avoidable_usd', null, 'mue_encounters', null, 'findings', '[]'::jsonb),
    'workflow', jsonb_build_object('skipped', 'locked'))
$$;

-- 3. Appeal payment events carry remit evidence.
alter table public.appeal_status_events add column kind text not null default 'status';
alter table public.appeal_status_events add constraint appeal_status_events_kind_check check (kind in ('status','payment_posted'));
alter table public.appeal_status_events add column remit_id uuid references public.remits(id);

-- 4. Won/partly won no longer take a typed amount: recovered dollars come only from a linked 835
--    (appeal_link_remit). p_recovered is deprecated and ignored; the denied amount is the recovery target.
create or replace function public.appeal_set_status(p_appeal uuid, p_status text, p_date date, p_recovered numeric)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare a appeals; v_amt numeric; v_ok boolean; v_date date := coalesce(p_date, current_date); v_line uuid; l record;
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
  select coalesce(d.denied_amount, cl.charge), d.claim_line_id into v_amt, v_line from denials d join claim_lines cl on cl.id = d.claim_line_id where d.id = a.denial_id;
  update appeals set status = p_status,
    sent_at = case when p_status = 'sent' then v_date else sent_at end,
    pending_at = case when p_status = 'pending' then v_date else pending_at end,
    closed_at = case when p_status in ('won','partly_won','lost') then v_date else null end,
    recovered_amount = case when p_status = 'lost' then 0 else recovered_amount end,
    updated_at = now()
  where id = p_appeal;
  insert into appeal_status_events (appeal_id, org_id, from_status, to_status, status_date, changed_by)
  values (p_appeal, a.org_id, a.status, p_status, v_date, auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), a.org_id, 'appeal_status_' || p_status, 'appeals', p_appeal);
  -- Recovery follows the appeal outcome; payment itself is still proven only by a later 835.
  if p_status in ('won','partly_won') then
    for l in select id, status from recovery_ledger where org_id = a.org_id and kind = 'denial' and claim_line_id = v_line
             and status in ('identified','in_progress','won_awaiting_payment') for update loop
      update recovery_ledger set status = 'won_awaiting_payment', appeal_id = p_appeal,
        evidence = jsonb_build_object('source', 'appeal', 'appeal_id', p_appeal, 'appeal_status', p_status, 'won_amount', round(v_amt, 2), 'decided_on', v_date),
        updated_at = now() where id = l.id;
      insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by) values (l.id, a.org_id, l.status, 'won_awaiting_payment', round(v_amt, 2), 'appeal', auth.uid());
      insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), a.org_id, 'recovery_status_won_awaiting_payment', 'recovery_ledger', l.id);
    end loop;
  elsif p_status = 'pending' and a.status in ('won','partly_won') then
    for l in select id from recovery_ledger where appeal_id = p_appeal and status = 'won_awaiting_payment' for update loop
      update recovery_ledger set status = 'in_progress', evidence = null, updated_at = now() where id = l.id;
      insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by) values (l.id, a.org_id, 'won_awaiting_payment', 'in_progress', null, 'appeal', auth.uid());
      insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), a.org_id, 'recovery_status_in_progress', 'recovery_ledger', l.id);
    end loop;
  end if;
end $function$;

-- 5. List the practice's 835 payment lines that could prove this appeal's recovery (no patient fields).
create or replace function public.appeal_remit_candidates(p_appeal uuid)
returns table (remit_id uuid, paid numeric, check_date date, check_number text, payer text)
language plpgsql stable security definer set search_path = public as $$
declare a appeals; v_line uuid;
begin
  select * into a from appeals where id = p_appeal;
  if a.id is null or not public.can_manage_actions(a.org_id) then raise exception 'Not allowed'; end if;
  select d.claim_line_id into v_line from denials d where d.id = a.denial_id;
  return query select r.id, r.paid, r.check_date, r.check_number, coalesce(py.name, 'Unknown payer')
    from remits r left join payers py on py.id = r.payer_id
    where r.org_id = a.org_id and r.claim_line_id = v_line and coalesce(r.paid, 0) > 0
    order by r.check_date desc nulls last;
end $$;
revoke all on function public.appeal_remit_candidates(uuid) from public, anon;
grant execute on function public.appeal_remit_candidates(uuid) to authenticated, service_role;

-- 6. Link a remit line as the ONLY source of an appeal's recovered dollars. Same evidence rules as the
--    automatic 835 match: same practice, same claim line, paid > 0, payment dated after the appeal was sent.
create or replace function public.appeal_link_remit(p_appeal uuid, p_remit uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a appeals; r remits; v_line uuid; l record; v_add numeric; v_new text; v_pct numeric := get_setting('recovery.full_payment_pct', 95);
begin
  select * into a from appeals where id = p_appeal for update;
  if a.id is null or not public.can_manage_actions(a.org_id) then raise exception 'Not allowed'; end if;
  if not public.feature_enabled('recovery_autopilot', a.org_id) then raise exception 'Not allowed'; end if;
  if a.status not in ('sent','pending','won','partly_won') then raise exception 'Only a submitted appeal can link a payment'; end if;
  select d.claim_line_id into v_line from denials d where d.id = a.denial_id;
  select * into r from remits where id = p_remit;
  if r.id is null or r.org_id <> a.org_id or r.claim_line_id is distinct from v_line then raise exception 'That payment does not match this appeal'; end if;
  if coalesce(r.paid, 0) <= 0 then raise exception 'The payment line has no paid amount'; end if;
  if r.check_date is null or (a.sent_at is not null and r.check_date <= a.sent_at) then raise exception 'The payment must be dated after the appeal was sent'; end if;
  update appeals set recovered_amount = round(r.paid, 2), updated_at = now() where id = p_appeal;
  insert into appeal_status_events (appeal_id, org_id, from_status, to_status, status_date, recovered_amount, changed_by, kind, remit_id)
  values (p_appeal, a.org_id, a.status, a.status, r.check_date, round(r.paid, 2), auth.uid(), 'payment_posted', p_remit);
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), a.org_id, 'appeal_payment_linked', 'appeals', p_appeal);
  -- Recovery ledger follows the same 835 evidence rules as the automatic remit match.
  for l in select * from recovery_ledger where org_id = a.org_id and claim_line_id = v_line and kind in ('denial','underpayment')
           and status in ('identified','in_progress','won_awaiting_payment') for update loop
    continue when l.baseline_check_date is not null and r.check_date <= l.baseline_check_date;
    v_add := round(r.paid - l.baseline_paid, 2);
    continue when v_add <= 0;
    v_new := case when v_add >= coalesce(case when l.status = 'won_awaiting_payment' then (l.evidence->>'won_amount')::numeric end, l.target_amount, l.identified_amount) * v_pct / 100
                  then 'recovered' else case when l.status = 'won_awaiting_payment' then 'won_awaiting_payment' else 'in_progress' end end;
    update recovery_ledger set status = v_new, recovered_amount = v_add,
      recovered_at = case when v_new = 'recovered' then r.check_date else null end,
      evidence = jsonb_build_object('source', '835', 'paid', r.paid, 'recovered', v_add, 'check_number', r.check_number,
        'payment_date', r.check_date, 'remit_id', r.id, 'file_id', r.source_file_id)
        || case when l.appeal_id is not null then jsonb_build_object('appeal_id', l.appeal_id, 'won_amount', l.evidence->'won_amount') else '{}'::jsonb end,
      updated_at = now()
    where id = l.id;
    insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by)
    values (l.id, l.org_id, l.status, v_new, v_add, '835', auth.uid());
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), l.org_id, 'recovery_auto_' || v_new, 'recovery_ledger', l.id);
  end loop;
end $$;
revoke all on function public.appeal_link_remit(uuid, uuid) from public, anon;
grant execute on function public.appeal_link_remit(uuid, uuid) to authenticated, service_role;

-- 7. Suggested overturn rates: computed nightly, shown to admins, and read by the denials engine only
--    after an admin approves one (approval writes the existing denials.overturn_rate engine setting).
create table public.overturn_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  payer_id uuid references public.payers(id),
  category text not null,
  closed integer not null,
  overturned integer not null,
  suggested_rate numeric(5,4) not null,
  status text not null default 'suggested' check (status in ('suggested','approved','dismissed')),
  decision_note text,
  computed_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
grant all on public.overturn_rates to service_role;
alter table public.overturn_rates enable row level security;
-- Deny by default: no table policies; every read/write goes through the functions below.

create or replace function public.overturn_rates_compute() returns integer
language plpgsql security definer set search_path = public as $$
declare o record; g record; n integer := 0; v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  for o in select id from public.organizations where public.feature_enabled('overturn_rate_suggestions', id) loop
    for g in select * from public.appeal_group_rates(o.id) loop
      continue when g.closed < v_min;
      update public.overturn_rates set closed = g.closed, overturned = g.overturned, suggested_rate = g.rate, computed_at = now()
      where org_id = o.id and payer_id is not distinct from g.payer_id and category = g.category and status = 'suggested';
      if not found then
        insert into public.overturn_rates (org_id, payer_id, category, closed, overturned, suggested_rate)
        values (o.id, g.payer_id, g.category, g.closed, g.overturned, g.rate);
      end if;
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function public.overturn_rates_compute() from public, anon, authenticated;
grant execute on function public.overturn_rates_compute() to service_role;

create or replace function public.admin_overturn_rates()
returns table (id uuid, org_id uuid, practice text, payer text, category text, closed integer, overturned integer,
               suggested_rate numeric, status text, computed_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query select r.id, r.org_id, o.name, coalesce(py.name, 'All payers'), r.category, r.closed, r.overturned,
                      r.suggested_rate, r.status, r.computed_at, r.decided_at
    from public.overturn_rates r join public.organizations o on o.id = r.org_id left join public.payers py on py.id = r.payer_id
    order by (r.status = 'suggested') desc, r.computed_at desc;
end $$;
revoke all on function public.admin_overturn_rates() from public, anon;
grant execute on function public.admin_overturn_rates() to authenticated;

create or replace function public.admin_decide_overturn_rate(p_id uuid, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.overturn_rates;
begin
  perform public.require_admin();
  perform public.security_require_step_up();
  if coalesce(trim(p_note), '') = '' then raise exception 'Enter a short reason'; end if;
  if char_length(trim(p_note)) > 140 then raise exception 'Keep the reason under 140 characters'; end if;
  select * into r from public.overturn_rates where id = p_id for update;
  if r.id is null then raise exception 'Not found'; end if;
  if p_decision not in ('approved','dismissed') then raise exception 'Invalid decision'; end if;
  if p_decision = 'approved' and (r.suggested_rate <= 0 or r.suggested_rate > 1) then raise exception 'The suggested rate is out of range'; end if;
  update public.overturn_rates set status = p_decision, decision_note = trim(p_note), decided_by = auth.uid(), decided_at = now() where id = p_id;
  if p_decision = 'approved' then
    insert into public.engine_settings (key, value, description, updated_by, updated_at)
    values ('denials.overturn_rate', to_jsonb(r.suggested_rate), 'Admin-approved appeal overturn rate used for the recoverable-denials estimate', auth.uid(), now())
    on conflict (key) do update set value = excluded.value, updated_by = auth.uid(), updated_at = now();
  end if;
  insert into public.audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'overturn_rate_' || p_decision, 'overturn_rates', p_id);
end $$;
revoke all on function public.admin_decide_overturn_rate(uuid, text, text) from public, anon;
grant execute on function public.admin_decide_overturn_rate(uuid, text, text) to authenticated;

-- 8. CRM payload: quick-win titles + count only (no dollar amounts, no patient data).
create or replace function public.build_crm_payload(p_org uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with o as (select * from organizations where id = p_org),
  owner as (
    select p.full_name, p.phone, u.email
    from profiles p join auth.users u on u.id = p.id
    where p.org_id = p_org and p.role = 'practice_owner' order by p.created_at limit 1),
  run as (
    select r.id, r.totals from audit_runs r
    where r.org_id = p_org and r.tier = 1 and r.status = 'complete' order by r.finished_at desc nulls last limit 1),
  t2 as (
    select r.id, r.totals, r.status from audit_runs r where r.org_id = p_org and r.tier = 2 order by r.created_at desc limit 1),
  ar as (select j.metrics from engine_jobs j join run on run.id = j.run_id where j.engine = 'ar'),
  den as (select j.metrics from engine_jobs j join run on run.id = j.run_id where j.engine = 'denials'),
  top3 as (
    select coalesce(jsonb_agg(t.title), '[]'::jsonb) titles from (
      select f.title from findings f join run on run.id = f.run_id
      where not (f.engine = 'exclusion' and f.category = 'pending_review')
      order by f.priority_score desc nulls last limit 3) t),
  qw as (
    select r.quick_wins from reports r join run on run.id = r.run_id
    where r.published_at is not null order by r.version desc limit 1)
  select jsonb_build_object(
    'org_id', o.id, 'crm_lead_id', o.crm_lead_id, 'lead_status', o.lead_status,
    'contact', jsonb_build_object('full_name', owner.full_name, 'email', owner.email, 'phone', owner.phone),
    'practice', jsonb_build_object('name', o.name, 'specialty', o.specialty, 'provider_count', o.provider_count,
                                   'pm_system', o.pm_system),
    'utm', coalesce(o.utm, '{}'::jsonb),
    'consent', jsonb_build_object('contact', o.contact_consent, 'text', o.contact_consent_text, 'at', o.contact_consent_at,
                                  'ip', host(o.contact_consent_ip)),
    'baa_signed_at', (select max(signed_at) from baa_agreements where org_id = p_org),
    'call_booked_at', o.call_booked_at,
    'audit', case when run.id is null then null else jsonb_build_object(
        'run_id', run.id,
        'headline_usd', run.totals->'headline_usd',
        'max_denial_rate_pct', (select max((x->>'denial_rate_lines_pct')::numeric)
                                from den, jsonb_array_elements(den.metrics->'by_payer') x),
        'days_in_ar', (select metrics->'days_in_ar' from ar),
        'top_findings', (select titles from top3),
        'quick_wins', (select jsonb_build_object('count', coalesce(jsonb_array_length(qw.quick_wins->'items'), 0),
          'titles', coalesce((select jsonb_agg(w->>'title') from jsonb_array_elements(coalesce(qw.quick_wins->'items', '[]'::jsonb)) w), '[]'::jsonb)) from qw),
        'report_path', '/app/audits/' || run.id || '/report') end,
    'tier2', case when t2.id is null then null else jsonb_build_object('run_id', t2.id, 'status', t2.status,
        'accuracy_pct', t2.totals->'accuracy_pct', 'undercode_annual_usd', t2.totals->'undercode_annual_usd',
        'overcode_projected_usd', t2.totals->'overcode_projected_usd') end)
  from o left join owner on true left join run on true left join t2 on true
$$;
revoke all on function public.build_crm_payload(uuid) from public, anon, authenticated;
grant execute on function public.build_crm_payload(uuid) to service_role;