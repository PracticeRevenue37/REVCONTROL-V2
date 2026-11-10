-- Rollback for EXCLUSION_IDENTITY_MEMORY_PROPOSED_2026-11-10.sql
DROP TRIGGER exclusion_checks_forget_on_confirm ON public.exclusion_checks;
DROP TRIGGER exclusion_clearances_keys ON public.exclusion_clearances;
CREATE OR REPLACE FUNCTION public.exclusion_apply_clearance()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
DROP FUNCTION public.exclusion_forget_on_confirm();
DROP FUNCTION public.exclusion_clearance_keys();
DROP INDEX public.exclusion_clearances_identity_idx;
ALTER TABLE public.exclusion_clearances DROP COLUMN person_key, DROP COLUMN record_key;
DROP FUNCTION public.exclusion_record_key(text, jsonb);
DROP FUNCTION public.exclusion_person_key(uuid, text, text, text);
-- Clearance rows themselves are never changed by the forward change except via the confirm trigger (logged in audit_log by admin_review_exclusion).
