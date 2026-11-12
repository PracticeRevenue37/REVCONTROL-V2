-- REVIEW / UNTESTED. No existing pending match is cleared by this DDL.
-- UNAPPLIED. Review only. Needs confirmed backup time + "SQL go".
-- Cleared "different person" decisions are remembered by PERSON + LIST RECORD instead of internal row ids.
--   person  = practice + subject type + normalised name + NPI (blank when none)
--   record  = SAM: SAM number | LEIE: last name + first name + DOB + exclusion date
-- Not used: staff DOB. It is stored encrypted, so SQL can't compare it without decrypting PHI.
-- The engine (engine_exclusion), admin_review_exclusion and admin_reverse_exclusion_confirmation are not edited.

CREATE OR REPLACE FUNCTION public.exclusion_person_key(p_org uuid, p_type text, p_name text, p_npi text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT md5(concat_ws('|', p_org, p_type, lower(regexp_replace(trim(coalesce(p_name,'')), '\s+', ' ', 'g')), trim(coalesce(p_npi,'')))) $$;

CREATE OR REPLACE FUNCTION public.exclusion_record_key(p_source text, p_rec jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT CASE WHEN p_rec IS NULL THEN NULL
    WHEN p_source = 'SAM' THEN CASE WHEN coalesce(p_rec->>'sam_number','') <> '' THEN 'SAM|' || (p_rec->>'sam_number') END
    ELSE md5(concat_ws('|', 'LEIE', lower(trim(p_rec->>'last_name')), lower(trim(p_rec->>'first_name')), p_rec->>'dob', p_rec->>'excl_date')) END $$;
-- A SAM record without a SAM number gets no key, so it never inherits a clearance (asks again).

ALTER TABLE public.exclusion_clearances ADD COLUMN person_key text, ADD COLUMN record_key text;
UPDATE public.exclusion_clearances k SET
  person_key = public.exclusion_person_key(x.org_id, x.subject_type, x.subject_name, x.subject_npi),
  record_key = public.exclusion_record_key(x.source, x.matched_record)
FROM public.exclusion_checks x WHERE x.id = k.check_id;   -- backfill: 5 rows, all 5 have a linked check
CREATE INDEX exclusion_clearances_identity_idx ON public.exclusion_clearances (org_id, source, person_key, record_key);

-- Fill keys on every new/updated clearance from its check (admin functions keep writing as today).
CREATE OR REPLACE FUNCTION public.exclusion_clearance_keys() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE x exclusion_checks;
BEGIN
  SELECT * INTO x FROM exclusion_checks WHERE id = NEW.check_id;
  IF FOUND THEN
    NEW.person_key := exclusion_person_key(x.org_id, x.subject_type, x.subject_name, x.subject_npi);
    NEW.record_key := exclusion_record_key(x.source, x.matched_record);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER exclusion_clearances_keys BEFORE INSERT OR UPDATE ON public.exclusion_clearances
  FOR EACH ROW EXECUTE FUNCTION public.exclusion_clearance_keys();

-- New possible matches: pre-clear when the same person + same list record was cleared before.
CREATE OR REPLACE FUNCTION public.exclusion_apply_clearance()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE k exclusion_clearances; pk text; rk text;
BEGIN
  IF NEW.result <> 'possible_match' OR NEW.review_decision IS NOT NULL OR NEW.matched_record IS NULL THEN RETURN NEW; END IF;
  pk := exclusion_person_key(NEW.org_id, NEW.subject_type, NEW.subject_name, NEW.subject_npi);
  rk := exclusion_record_key(NEW.source, NEW.matched_record);
  IF rk IS NULL OR nullif(btrim(NEW.subject_name),'') IS NULL THEN RETURN NEW; END IF;
  -- Without NPI, only the original subject row can reuse a clearance.
  -- Same-name/no-NPI reimports require review; never clear a new person by name alone.
  IF nullif(btrim(NEW.subject_npi),'') IS NULL AND
     ((NEW.subject_type='provider' AND (SELECT count(*) FROM providers p WHERE p.org_id=NEW.org_id AND lower(regexp_replace(btrim(p.full_name),'\s+',' ','g'))=lower(regexp_replace(btrim(NEW.subject_name),'\s+',' ','g')))<>1)
      OR (NEW.subject_type='staff' AND (SELECT count(*) FROM staff_roster p WHERE p.org_id=NEW.org_id AND lower(regexp_replace(btrim(concat_ws(' ',p.first_name,p.last_name)),'\s+',' ','g'))=lower(regexp_replace(btrim(NEW.subject_name),'\s+',' ','g')))<>1)
      OR NEW.subject_type NOT IN ('provider','staff')) THEN RETURN NEW; END IF;
  SELECT * INTO k FROM exclusion_clearances
   WHERE org_id = NEW.org_id AND source = NEW.source AND person_key = pk AND record_key = rk
     AND (nullif(btrim(NEW.subject_npi),'') IS NOT NULL OR subject_id=NEW.subject_id)
   ORDER BY cleared_at DESC LIMIT 1;
  IF FOUND THEN
    NEW.review_decision := 'cleared'; NEW.reviewed_by := k.cleared_by; NEW.reviewed_at := now(); NEW.cleared_from := k.id;
    NEW.review_note := format('Previously cleared on %s by %s', to_char(k.cleared_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
                              coalesce((SELECT full_name FROM profiles WHERE id = k.cleared_by), 'an admin'));
  END IF;
  RETURN NEW;
END $function$;
-- (trigger exclusion_checks_apply_clearance already calls this function; unchanged)

-- A confirmation forgets the clearance by identity too (today it only forgets the same row id).
CREATE OR REPLACE FUNCTION public.exclusion_forget_on_confirm() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  DELETE FROM exclusion_clearances WHERE org_id = NEW.org_id AND source = NEW.source
    AND person_key = exclusion_person_key(NEW.org_id, NEW.subject_type, NEW.subject_name, NEW.subject_npi)
    AND record_key = exclusion_record_key(NEW.source, NEW.matched_record);
  RETURN NEW;
END $$;
CREATE TRIGGER exclusion_checks_forget_on_confirm AFTER UPDATE OF review_decision ON public.exclusion_checks
  FOR EACH ROW WHEN (NEW.review_decision = 'confirmed' AND OLD.review_decision IS DISTINCT FROM 'confirmed')
  EXECUTE FUNCTION public.exclusion_forget_on_confirm();

REVOKE ALL ON FUNCTION public.exclusion_clearance_keys(), public.exclusion_forget_on_confirm() FROM PUBLIC, anon, authenticated;

-- ===== Existing pending rows (NOT included; needs your separate decision) =====
-- The trigger acts on NEW checks only. Run 8af1b3f4's two Maria rows stay pending until the next audit run
-- re-checks her, or until you approve a one-time re-apply. Dry run says the new rule would match both.

REVOKE ALL ON FUNCTION public.exclusion_person_key(uuid,text,text,text),public.exclusion_record_key(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.exclusion_person_key(uuid,text,text,text),public.exclusion_record_key(text,jsonb),public.exclusion_clearance_keys(),public.exclusion_forget_on_confirm() TO service_role;
