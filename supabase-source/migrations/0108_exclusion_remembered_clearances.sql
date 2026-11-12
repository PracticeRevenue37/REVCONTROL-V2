-- Remember "different person" clearances for the same person and the same exclusion record; a changed record or person asks again.
CREATE TABLE public.exclusion_clearances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  subject_type text NOT NULL,
  subject_id uuid NOT NULL,
  source text NOT NULL,
  person_hash text NOT NULL,
  record_hash text NOT NULL,
  cleared_by uuid,
  cleared_at timestamptz NOT NULL DEFAULT now(),
  check_id uuid,
  UNIQUE (org_id, subject_type, subject_id, source, person_hash, record_hash)
);
GRANT SELECT ON public.exclusion_clearances TO authenticated;
GRANT ALL ON public.exclusion_clearances TO service_role;
ALTER TABLE public.exclusion_clearances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read exclusion clearances" ON public.exclusion_clearances FOR SELECT TO authenticated USING (public.is_admin());

ALTER TABLE public.exclusion_checks ADD COLUMN cleared_from uuid REFERENCES public.exclusion_clearances(id) ON DELETE SET NULL;

CREATE FUNCTION public.exclusion_person_hash(p_name text, p_npi text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT md5(concat_ws('|', lower(trim(coalesce(p_name, ''))), trim(coalesce(p_npi, '')))) $$;

-- Applies a remembered clearance to a new possible match before findings are written, so the run is not held.
CREATE FUNCTION public.exclusion_apply_clearance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;
CREATE TRIGGER exclusion_checks_apply_clearance BEFORE INSERT ON public.exclusion_checks FOR EACH ROW EXECUTE FUNCTION public.exclusion_apply_clearance();

CREATE OR REPLACE FUNCTION public.admin_review_exclusion(p_check uuid, p_decision text, p_note text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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

REVOKE ALL ON FUNCTION public.exclusion_apply_clearance() FROM PUBLIC, anon, authenticated;