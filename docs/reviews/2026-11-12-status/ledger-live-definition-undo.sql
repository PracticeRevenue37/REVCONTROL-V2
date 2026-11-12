-- REVIEW ONLY. Live definition/ACL capture 12 Nov 2026 ~09:25 UTC. Recapture before execution.

-- recovery_sync_run: a09f01a1d6628d8bd8ddacff16330498
CREATE OR REPLACE FUNCTION public.recovery_sync_run(p_run uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid; n int := 0; k int;
begin
  select org_id into v_org from audit_runs where id = p_run;
  if v_org is null then return 0; end if;
  if auth.uid() is not null and not public.is_admin() then raise exception 'Not allowed'; end if;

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

  insert into recovery_ledger (org_id, run_id, finding_id, source_key, engine, category, kind, title, identified_amount)
  select v_org, p_run, f.id, 'finding:' || p_run || ':' || f.engine || ':' || f.category || ':' || md5(f.title),
    f.engine, f.category, 'other', f.title, round(f.dollar_impact, 2)
  from findings f
  where f.run_id = p_run and coalesce(f.dollar_impact, 0) > 0 and coalesce(f.status, 'open') <> 'rejected'
    and ((f.engine = 'ar' and f.category = 'aged_ar') or (f.engine = 'ncci' and f.category = 'ptp_missing_modifier'))
  on conflict (org_id, source_key) do nothing;
  get diagnostics k = row_count; n := n + k;
  return n;
end $function$;
ALTER FUNCTION public.recovery_sync_run(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.recovery_sync_run(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.recovery_sync_run(uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.recovery_sync_run(uuid) TO service_role;

-- exclusion_apply_clearance: 66d60db57aa495a75ce81dbc986c19f8
CREATE OR REPLACE FUNCTION public.exclusion_apply_clearance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE k exclusion_clearances;
BEGIN
  IF NEW.result <> 'possible_match' OR NEW.review_decision IS NOT NULL OR NEW.matched_record IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO k FROM exclusion_clearances
   WHERE org_id = NEW.org_id AND subject_type = NEW.subject_type AND subject_id = NEW.subject_id AND source = NEW.source
     AND person_hash = public.exclusion_person_hash(NEW.subject_name, NEW.subject_npi) AND record_hash = md5(NEW.matched_record::text)
   ORDER BY cleared_at DESC LIMIT 1;
  IF FOUND THEN
    NEW.review_decision := 'cleared'; NEW.reviewed_by := k.cleared_by; NEW.reviewed_at := now(); NEW.cleared_from := k.id;
    NEW.review_note := format('Previously cleared on %s by %s', to_char(k.cleared_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
                              coalesce((SELECT full_name FROM profiles WHERE id = k.cleared_by), 'an admin'));
  END IF;
  RETURN NEW;
END $function$;
ALTER FUNCTION public.exclusion_apply_clearance() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.exclusion_apply_clearance() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.exclusion_apply_clearance() TO postgres;
GRANT EXECUTE ON FUNCTION public.exclusion_apply_clearance() TO service_role;

-- exclusion_match_key: c6769bbbe36d60fd8a7f58ca0cd9c39b
CREATE OR REPLACE FUNCTION public.exclusion_match_key(p_org uuid, p_type text, p_subject uuid, p_source text, p_rec jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select concat_ws('|', p_org, p_type, p_subject, p_source, p_rec->>'npi', lower(p_rec->>'last_name'), lower(p_rec->>'first_name'), p_rec->>'excl_date')
$function$;
ALTER FUNCTION public.exclusion_match_key(uuid,text,uuid,text,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.exclusion_match_key(uuid,text,uuid,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.exclusion_match_key(uuid,text,uuid,text,jsonb) TO postgres;
GRANT EXECUTE ON FUNCTION public.exclusion_match_key(uuid,text,uuid,text,jsonb) TO anon;
GRANT EXECUTE ON FUNCTION public.exclusion_match_key(uuid,text,uuid,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.exclusion_match_key(uuid,text,uuid,text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.exclusion_match_key(uuid,text,uuid,text,jsonb) TO PUBLIC;

-- exclusion_person_hash: 834e0722738345eb6b05840585328962
CREATE OR REPLACE FUNCTION public.exclusion_person_hash(p_name text, p_npi text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT md5(concat_ws('|', lower(trim(coalesce(p_name, ''))), trim(coalesce(p_npi, '')))) $function$;
ALTER FUNCTION public.exclusion_person_hash(text,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.exclusion_person_hash(text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.exclusion_person_hash(text,text) TO postgres;
GRANT EXECUTE ON FUNCTION public.exclusion_person_hash(text,text) TO anon;
GRANT EXECUTE ON FUNCTION public.exclusion_person_hash(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.exclusion_person_hash(text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.exclusion_person_hash(text,text) TO PUBLIC;

-- admin_review_exclusion: 6fae16293c4ec74559e12a65b0da29a6
CREATE OR REPLACE FUNCTION public.admin_review_exclusion(p_check uuid, p_decision text, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record; v_key text; r record; v_runs uuid[] := '{}'; v_run uuid; v_released uuid[] := '{}';
begin
  perform public.require_admin();
  if p_decision not in ('confirmed','cleared') then raise exception 'Decision must be confirmed or cleared'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Please record how you verified this (e.g. NPI / DOB checked)'; end if;
  select * into c from exclusion_checks where id = p_check;
  if c is null then raise exception 'Check not found'; end if;
  v_key := public.exclusion_match_key(c.org_id, c.subject_type, c.subject_id, c.source, c.matched_record);
  for r in
    update exclusion_checks x set review_decision = p_decision, review_note = trim(p_note), reviewed_by = auth.uid(), reviewed_at = now(),
           result = case when p_decision = 'confirmed' then 'confirmed_match' else x.result end
     where x.result <> 'clear' and (x.id = p_check or (x.review_decision is null
           and public.exclusion_match_key(x.org_id, x.subject_type, x.subject_id, x.source, x.matched_record) = v_key))
    returning x.id, x.run_id, x.org_id, x.subject_type, x.subject_id, x.source, x.subject_name, x.subject_npi, x.matched_record, x.result
  loop
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'exclusion_' || p_decision, 'exclusion_checks', r.id);
    if p_decision = 'cleared' and r.result = 'possible_match' and r.matched_record is not null then
      insert into exclusion_clearances (org_id, subject_type, subject_id, source, person_hash, record_hash, cleared_by, check_id)
      values (r.org_id, r.subject_type, r.subject_id, r.source, public.exclusion_person_hash(r.subject_name, r.subject_npi), md5(r.matched_record::text), auth.uid(), r.id)
      on conflict (org_id, subject_type, subject_id, source, person_hash, record_hash) do update set cleared_by = excluded.cleared_by, cleared_at = now(), check_id = excluded.check_id;
    elsif p_decision = 'confirmed' and r.matched_record is not null then
      delete from exclusion_clearances where org_id = r.org_id and subject_type = r.subject_type and subject_id = r.subject_id and source = r.source
        and person_hash = public.exclusion_person_hash(r.subject_name, r.subject_npi) and record_hash = md5(r.matched_record::text);
    end if;
    if not r.run_id = any(v_runs) then v_runs := v_runs || r.run_id; end if;
  end loop;
  foreach v_run in array v_runs loop
    perform public.sync_exclusion_findings(v_run);
    if v_run <> c.run_id and public.run_hold_reason(v_run) is null then v_released := v_released || v_run; end if;
  end loop;
  return jsonb_build_object('run_id', c.run_id, 'still_held', public.run_hold_reason(c.run_id) is not null, 'released_runs', to_jsonb(v_released));
end $function$;
ALTER FUNCTION public.admin_review_exclusion(uuid,text,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_review_exclusion(uuid,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_review_exclusion(uuid,text,text) TO postgres;
GRANT EXECUTE ON FUNCTION public.admin_review_exclusion(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_exclusion(uuid,text,text) TO service_role;

-- admin_reverse_exclusion_confirmation: 8be995725681ff1fda8d12b568371d85
CREATE OR REPLACE FUNCTION public.admin_reverse_exclusion_confirmation(p_check uuid, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record; v_key text; r record; v_runs uuid[] := '{}'; v_run uuid; v_released uuid[] := '{}';
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if coalesce(trim(p_note), '') = '' then raise exception 'Please record why this confirmed match is being reversed'; end if;
  select * into c from exclusion_checks where id = p_check;
  if c is null then raise exception 'Check not found'; end if;
  if c.review_decision is distinct from 'confirmed' then raise exception 'Only a confirmed match can be reversed'; end if;
  v_key := public.exclusion_match_key(c.org_id, c.subject_type, c.subject_id, c.source, c.matched_record);
  for r in
    update exclusion_checks x set
        review_history = x.review_history || jsonb_build_array(jsonb_build_object('decision', x.review_decision, 'by', x.reviewed_by, 'at', x.reviewed_at, 'note', x.review_note)),
        review_decision = 'cleared', review_note = trim(p_note), reviewed_by = auth.uid(), reviewed_at = now(),
        -- Confirm overwrote result; restore name-only unless the list record's NPI actually matches.
        result = case when x.matched_record->>'npi' is not null and x.matched_record->>'npi' = x.subject_npi then x.result else 'possible_match' end
     where x.review_decision = 'confirmed' and public.exclusion_match_key(x.org_id, x.subject_type, x.subject_id, x.source, x.matched_record) = v_key
    returning x.id, x.run_id, x.org_id, x.subject_type, x.subject_id, x.source, x.subject_name, x.subject_npi, x.matched_record
  loop
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'exclusion_confirmation_reversed', 'exclusion_checks', r.id);
    if r.matched_record is not null then
      insert into exclusion_clearances (org_id, subject_type, subject_id, source, person_hash, record_hash, cleared_by, check_id)
      values (r.org_id, r.subject_type, r.subject_id, r.source, public.exclusion_person_hash(r.subject_name, r.subject_npi), md5(r.matched_record::text), auth.uid(), r.id)
      on conflict (org_id, subject_type, subject_id, source, person_hash, record_hash) do update set cleared_by = excluded.cleared_by, cleared_at = now(), check_id = excluded.check_id;
    end if;
    if not r.run_id = any(v_runs) then v_runs := v_runs || r.run_id; end if;
  end loop;
  foreach v_run in array v_runs loop
    perform public.sync_exclusion_findings(v_run);
    if v_run <> c.run_id and public.run_hold_reason(v_run) is null then v_released := v_released || v_run; end if;
  end loop;
  return jsonb_build_object('run_id', c.run_id, 'still_held', public.run_hold_reason(c.run_id) is not null, 'released_runs', to_jsonb(v_released));
end $function$;
ALTER FUNCTION public.admin_reverse_exclusion_confirmation(uuid,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_reverse_exclusion_confirmation(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reverse_exclusion_confirmation(uuid,text) TO postgres;
GRANT EXECUTE ON FUNCTION public.admin_reverse_exclusion_confirmation(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reverse_exclusion_confirmation(uuid,text) TO service_role;
