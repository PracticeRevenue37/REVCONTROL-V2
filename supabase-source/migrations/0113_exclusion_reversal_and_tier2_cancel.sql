ALTER TYPE public.run_status ADD VALUE IF NOT EXISTS 'cancelled';

ALTER TABLE public.exclusion_checks ADD COLUMN IF NOT EXISTS review_history jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMENT ON COLUMN public.exclusion_checks.review_history IS 'Earlier review decisions kept when a decision is reversed (decision, by, at, note). Never trimmed.';
ALTER TABLE public.audit_runs ADD COLUMN IF NOT EXISTS cancelled_at timestamptz, ADD COLUMN IF NOT EXISTS cancelled_by uuid, ADD COLUMN IF NOT EXISTS cancel_reason text;

CREATE OR REPLACE FUNCTION public.admin_reverse_exclusion_confirmation(p_check uuid, p_note text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
REVOKE ALL ON FUNCTION public.admin_reverse_exclusion_confirmation(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_reverse_exclusion_confirmation(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_cancel_tier2_request(p_run uuid, p_reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r record;
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if coalesce(trim(p_reason), '') = '' then raise exception 'Please give a reason for cancelling'; end if;
  select id, org_id, tier, status::text as status into r from audit_runs where id = p_run for update;
  if r is null then raise exception 'Audit not found'; end if;
  if r.tier <> 2 or r.status <> 'awaiting_notes' then raise exception 'Only a chart-review request waiting for notes can be cancelled'; end if;
  update audit_runs set status = 'cancelled'::run_status, cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason) where id = p_run;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'tier2_request_cancelled', 'audit_runs', p_run);
end $function$;
REVOKE ALL ON FUNCTION public.admin_cancel_tier2_request(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_cancel_tier2_request(uuid, text) TO authenticated;