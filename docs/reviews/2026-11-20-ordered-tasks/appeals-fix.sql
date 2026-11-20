-- REVIEW ONLY. Refreshed against the 19 Nov 2026 catalog; NOT APPLIED.
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.appeals, public.appeal_status_events
FROM PUBLIC, anon, authenticated, sandbox_exec;

-- Staff here means existing authorized coder/admin; sales remains denied.
ALTER POLICY "appeal events read" ON "public"."appeal_status_events"
  USING (public.is_internal_reviewer() AND (can_manage_actions(org_id)));
ALTER POLICY "appeals read" ON "public"."appeals"
  USING (public.is_internal_reviewer() AND (can_manage_actions(org_id)));

CREATE OR REPLACE FUNCTION public.appeal_letter_source(p_appeal uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a appeals; v jsonb;
begin
  select * into a from appeals where id = p_appeal;
  if a.id is null or not ((public.is_internal_reviewer() AND public.can_manage_actions(a.org_id)) and public.can_see_phi(a.org_id)) then raise exception 'Not allowed'; end if;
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
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_link_remit(p_appeal uuid, p_remit uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a appeals; r remits; v_line uuid; l record; v_add numeric; v_new text; v_pct numeric := get_setting('recovery.full_payment_pct', 95);
begin
  select * into a from appeals where id = p_appeal for update;
  if a.id is null or not (public.is_internal_reviewer() AND public.can_manage_actions(a.org_id)) then raise exception 'Not allowed'; end if;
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
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_remit_candidates(p_appeal uuid)
 RETURNS TABLE(remit_id uuid, paid numeric, check_date date, check_number text, payer text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a appeals; v_line uuid;
begin
  select * into a from appeals where id = p_appeal;
  if a.id is null or not (public.is_internal_reviewer() AND public.can_manage_actions(a.org_id)) then raise exception 'Not allowed'; end if;
  select d.claim_line_id into v_line from denials d where d.id = a.denial_id;
  return query select r.id, r.paid, r.check_date, r.check_number, coalesce(py.name, 'Unknown payer')
    from remits r left join payers py on py.id = r.payer_id
    where r.org_id = a.org_id and r.claim_line_id = v_line and coalesce(r.paid, 0) > 0
    order by r.check_date desc nulls last;
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_save_letter(p_appeal uuid, p_text text, p_ai boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid;
begin
  select org_id into v_org from appeals where id = p_appeal;
  if v_org is null or not (public.is_internal_reviewer() AND public.can_manage_actions(v_org)) then raise exception 'Not allowed'; end if;
  if p_text is null or length(p_text) < 200 or length(p_text) > 8000 then raise exception 'Letter text is not valid'; end if;
  if regexp_replace(p_text, '\{\{[A-Z][A-Z0-9_]*\}\}', '', 'g') ~ '[0-9]' then raise exception 'Letter wording may not contain numbers'; end if;
  update appeals set letter_text = p_text, letter_ai = coalesce(p_ai, false), letter_checked_at = now(), updated_at = now() where id = p_appeal;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'appeal_letter_saved', 'appeals', p_appeal);
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_set_attachment(p_appeal uuid, p_key text, p_done boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid;
begin
  select org_id into v_org from appeals where id = p_appeal;
  if v_org is null or not (public.is_internal_reviewer() AND public.can_manage_actions(v_org)) then raise exception 'Not allowed'; end if;
  update appeals set attachments = (select jsonb_agg(case when e->>'key' = p_key then jsonb_set(e, '{done}', to_jsonb(coalesce(p_done, false))) else e end)
                                    from jsonb_array_elements(attachments) e), updated_at = now()
  where id = p_appeal and exists (select 1 from jsonb_array_elements(attachments) e where e->>'key' = p_key);
  if not found then raise exception 'Unknown checklist item'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'appeal_checklist_updated', 'appeals', p_appeal);
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_set_status(p_appeal uuid, p_status text, p_date date, p_recovered numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a appeals; v_amt numeric; v_ok boolean; v_date date := coalesce(p_date, current_date); v_line uuid; l record;
begin
  select * into a from appeals where id = p_appeal for update;
  if a.id is null or not (public.is_internal_reviewer() AND public.can_manage_actions(a.org_id)) then raise exception 'Not allowed'; end if;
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
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_start(p_denial uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid; v_cat text; v_id uuid;
begin
  select org_id, appeal_letter_category(category) into v_org, v_cat from denials where id = p_denial;
  if v_org is null or not (public.is_internal_reviewer() AND public.can_manage_actions(v_org)) then raise exception 'Not allowed'; end if;
  if v_cat is null then raise exception 'No letter template for this denial category'; end if;
  select id into v_id from appeals where denial_id = p_denial;
  if v_id is not null then return v_id; end if;
  insert into appeals (org_id, denial_id, letter_category, attachments, created_by)
  values (v_org, p_denial, v_cat, appeal_default_attachments(v_cat), auth.uid()) returning id into v_id;
  insert into appeal_status_events (appeal_id, org_id, from_status, to_status, status_date, changed_by)
  values (v_id, v_org, null, 'draft', current_date, auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'appeal_created', 'appeals', v_id);
  return v_id;
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_status_export(p_org uuid)
 RETURNS TABLE(claim_ref text, payer text, carc text, category text, letter text, amount numeric, status text, appeal_deadline date, sent_at date, pending_at date, closed_at date, recovered_amount numeric, checklist_done text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_org is null or not (public.is_internal_reviewer() AND public.can_manage_actions(p_org)) then raise exception 'Not allowed'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org, 'export_appeal_statuses', 'organizations', p_org);
  return query
  select case when c.claim_number is null then null else '••' || right(c.claim_number, 4) end, coalesce(py.name, 'Unknown payer'), d.carc,
    coalesce(d.category, 'other'),
    case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end,
    coalesce(d.denied_amount, cl.charge), coalesce(a.status, 'not_started'), d.appeal_deadline, a.sent_at, a.pending_at,
    a.closed_at, a.recovered_amount,
    case when a.id is null then null else (select count(*) filter (where (e->>'done')::boolean) || ' of ' || count(*) from jsonb_array_elements(a.attachments) e) end
  from denials d join claim_lines cl on cl.id = d.claim_line_id join claims c on c.id = cl.claim_id
  left join payers py on py.id = d.payer_id
  left join appeals a on a.denial_id = d.id
  where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
        and (d.appeal_deadline is null or d.appeal_deadline >= current_date)))
  order by d.appeal_deadline nulls last;
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_workbench(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not (public.is_internal_reviewer() AND public.can_manage_actions(p_org)) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
   allowed_by_code as materialized (
     select c.payer_id, cl.cpt, avg(cl.allowed / nullif(cl.units, 0)) as unit_allowed
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id, cl.cpt
   ),
   allowed_by_payer as materialized (
     select c.payer_id, sum(cl.allowed) / nullif(sum(cl.charge), 0) as charge_ratio
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id
   ),
  base as (
    select d.id, a.id aid, a.status ast,
      case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end lc,
      coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      round(coalesce(ac.unit_allowed * cl.units, ar.charge_ratio * cl.charge, 0), 2) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
     left join allowed_by_code ac on ac.payer_id = d.payer_id and ac.cpt = cl.cpt
     left join allowed_by_payer ar on ar.payer_id = d.payer_id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * v_over, 2) end, v_over
  from base b order by b.dl nulls last, b.amt desc;
end $function$
;
CREATE OR REPLACE FUNCTION public.appeal_write_off_recovery(p_appeal uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a appeals; l record; n integer := 0;
begin
  select * into a from appeals where id = p_appeal;
  if a.id is null or not (public.is_internal_reviewer() AND public.can_manage_actions(a.org_id)) then raise exception 'Not allowed'; end if;
  if a.status <> 'lost' then raise exception 'Only a lost appeal can write off its Recovery line'; end if;
  for l in select r.id, r.status from recovery_ledger r join denials d on d.claim_line_id = r.claim_line_id and d.id = a.denial_id
           where r.org_id = a.org_id and r.kind = 'denial' and r.status in ('identified','in_progress','won_awaiting_payment') for update of r loop
    update recovery_ledger set status = 'written_off', recovered_amount = null, recovered_at = null, appeal_id = p_appeal, updated_at = now() where id = l.id;
    insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by) values (l.id, a.org_id, l.status, 'written_off', null, 'appeal', auth.uid());
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), a.org_id, 'recovery_status_written_off', 'recovery_ledger', l.id);
    n := n + 1;
  end loop;
  return n;
end $function$
;
