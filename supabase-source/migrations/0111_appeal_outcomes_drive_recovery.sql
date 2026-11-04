-- Appeals and Recovery tell one story: a won appeal marks the matching denial line "won_awaiting_payment"; only a later 835 makes it recovered; a lost appeal writes off only on user confirmation.
ALTER TABLE public.recovery_ledger DROP CONSTRAINT recovery_ledger_status_check;
ALTER TABLE public.recovery_ledger ADD CONSTRAINT recovery_ledger_status_check CHECK (status = ANY (ARRAY['identified','in_progress','won_awaiting_payment','recovered','written_off','not_pursued']));
ALTER TABLE public.recovery_events DROP CONSTRAINT recovery_events_source_check;
ALTER TABLE public.recovery_events ADD CONSTRAINT recovery_events_source_check CHECK (source = ANY (ARRAY['manual','835','sync','appeal']));
ALTER TABLE public.recovery_ledger ADD COLUMN appeal_id uuid REFERENCES public.appeals(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.appeal_set_status(p_appeal uuid, p_status text, p_date date, p_recovered numeric)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
  -- Recovery follows the appeal outcome; payment itself is still proven only by a later 835.
  if p_status in ('won','partly_won') then
    for l in select id, status from recovery_ledger where org_id = a.org_id and kind = 'denial' and claim_line_id = v_line
             and status in ('identified','in_progress','won_awaiting_payment') for update loop
      update recovery_ledger set status = 'won_awaiting_payment', appeal_id = p_appeal,
        evidence = jsonb_build_object('source', 'appeal', 'appeal_id', p_appeal, 'appeal_status', p_status, 'won_amount', round(p_recovered, 2), 'decided_on', v_date),
        updated_at = now() where id = l.id;
      insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by) values (l.id, a.org_id, l.status, 'won_awaiting_payment', round(p_recovered, 2), 'appeal', auth.uid());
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

-- Lost appeal: write off the matching Recovery line only when the user confirms.
CREATE FUNCTION public.appeal_write_off_recovery(p_appeal uuid) RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare a appeals; l record; n integer := 0;
begin
  select * into a from appeals where id = p_appeal;
  if a.id is null or not public.can_manage_actions(a.org_id) then raise exception 'Not allowed'; end if;
  if a.status <> 'lost' then raise exception 'Only a lost appeal can write off its Recovery line'; end if;
  for l in select r.id, r.status from recovery_ledger r join denials d on d.claim_line_id = r.claim_line_id and d.id = a.denial_id
           where r.org_id = a.org_id and r.kind = 'denial' and r.status in ('identified','in_progress','won_awaiting_payment') for update of r loop
    update recovery_ledger set status = 'written_off', recovered_amount = null, recovered_at = null, appeal_id = p_appeal, updated_at = now() where id = l.id;
    insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by) values (l.id, a.org_id, l.status, 'written_off', null, 'appeal', auth.uid());
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), a.org_id, 'recovery_status_written_off', 'recovery_ledger', l.id);
    n := n + 1;
  end loop;
  return n;
end $function$;
REVOKE ALL ON FUNCTION public.appeal_write_off_recovery(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.appeal_write_off_recovery(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recovery_match_remit()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare l recovery_ledger; v_add numeric; v_new text; v_pct numeric := get_setting('recovery.full_payment_pct', 95);
begin
  if new.claim_line_id is null or new.check_date is null or coalesce(new.paid, 0) <= 0 then return new; end if;
  for l in select * from recovery_ledger where claim_line_id = new.claim_line_id and kind in ('denial','underpayment')
           and status in ('identified','in_progress','won_awaiting_payment') for update loop
    continue when l.baseline_check_date is not null and new.check_date <= l.baseline_check_date;
    v_add := round(new.paid - l.baseline_paid, 2);
    continue when v_add <= 0;
    -- A won appeal sets the amount the payer owes; otherwise the line's target.
    v_new := case when v_add >= coalesce(case when l.status = 'won_awaiting_payment' then (l.evidence->>'won_amount')::numeric end, l.target_amount, l.identified_amount) * v_pct / 100
                  then 'recovered' else case when l.status = 'won_awaiting_payment' then 'won_awaiting_payment' else 'in_progress' end end;
    update recovery_ledger set status = v_new, recovered_amount = v_add,
      recovered_at = case when v_new = 'recovered' then new.check_date else null end,
      evidence = jsonb_build_object('source', '835', 'paid', new.paid, 'recovered', v_add, 'check_number', new.check_number,
        'payment_date', new.check_date, 'remit_id', new.id, 'file_id', new.source_file_id)
        || case when l.appeal_id is not null then jsonb_build_object('appeal_id', l.appeal_id, 'won_amount', l.evidence->'won_amount') else '{}'::jsonb end,
      updated_at = now()
    where id = l.id;
    insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source)
    values (l.id, l.org_id, l.status, v_new, v_add, '835');
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (null, l.org_id, 'recovery_auto_' || v_new, 'recovery_ledger', l.id);
  end loop;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.recovery_set_status(p_line uuid, p_status text, p_amount numeric, p_date date)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
  update recovery_ledger set status = p_status,
    recovered_amount = case when p_status in ('recovered','in_progress') then coalesce(round(p_amount, 2), recovered_amount) else null end,
    recovered_at = case when p_status = 'recovered' then v_date else null end,
    evidence = case when p_status = 'recovered' then jsonb_build_object('source', 'manual', 'recovered', round(p_amount, 2), 'payment_date', v_date) else evidence end,
    updated_at = now()
  where id = p_line;
  insert into recovery_events (ledger_id, org_id, from_status, to_status, amount, source, changed_by)
  values (p_line, l.org_id, l.status, p_status, round(p_amount, 2), 'manual', auth.uid());
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), l.org_id, 'recovery_status_' || p_status, 'recovery_ledger', p_line);
end $function$;

CREATE OR REPLACE FUNCTION public._recovery_stats(p_orgs uuid[])
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  with l as (select * from recovery_ledger where org_id = any(p_orgs))
  select jsonb_build_object(
    'lines', (select count(*) from l),
    'identified', (select coalesce(sum(identified_amount), 0) from l),
    'recovered', (select coalesce(sum(recovered_amount), 0) from l where status = 'recovered'),
    'in_progress_paid', (select coalesce(sum(recovered_amount), 0) from l where status in ('in_progress','won_awaiting_payment')),
    'open', (select coalesce(sum(identified_amount), 0) from l where status in ('identified','in_progress','won_awaiting_payment')),
    'won_awaiting', (select coalesce(sum((evidence->>'won_amount')::numeric), 0) from l where status = 'won_awaiting_payment'),
    'written_off', (select coalesce(sum(identified_amount), 0) from l where status = 'written_off'),
    'not_pursued', (select coalesce(sum(identified_amount), 0) from l where status = 'not_pursued'),
    'recovered_lines', (select count(*) from l where status = 'recovered'),
    'recovered_pct', (select round(100 * coalesce(sum(recovered_amount) filter (where status = 'recovered'), 0) / nullif(sum(identified_amount), 0), 1) from l),
    'avg_days', (select round(avg(greatest(recovered_at - identified_at, 0)), 1) from l where status = 'recovered' and recovered_at is not null),
    'by_month', (select coalesce(jsonb_agg(m order by m.month), '[]') from (
        select mo as month,
          coalesce(sum(identified_amount) filter (where to_char(identified_at, 'YYYY-MM') = mo), 0) identified,
          coalesce(sum(recovered_amount) filter (where status = 'recovered' and to_char(recovered_at, 'YYYY-MM') = mo), 0) recovered,
          coalesce(sum(identified_amount) filter (where status in ('identified','in_progress','won_awaiting_payment') and to_char(identified_at, 'YYYY-MM') = mo), 0) open
        from l, (select distinct to_char(identified_at, 'YYYY-MM') mo from l union select distinct to_char(recovered_at, 'YYYY-MM') from l where recovered_at is not null) ms
        group by mo) m),
    'by_category', (select coalesce(jsonb_agg(c order by c.identified desc), '[]') from (
        select engine, category, count(*) lines, sum(identified_amount) identified,
          coalesce(sum(recovered_amount) filter (where status = 'recovered'), 0) recovered,
          coalesce(sum(identified_amount) filter (where status in ('identified','in_progress','won_awaiting_payment')), 0) open
        from l group by engine, category) c))
$function$;