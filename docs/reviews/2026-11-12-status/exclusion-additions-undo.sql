-- REVIEW ONLY: restore exclusion_apply_clearance from ledger-live-definition-undo.sql first.
DROP TRIGGER IF EXISTS exclusion_clearances_keys ON public.exclusion_clearances;
DROP TRIGGER IF EXISTS exclusion_checks_forget_on_confirm ON public.exclusion_checks;
-- Keep added columns/indexes and stored identity values; retire helpers instead of destroying data.
REVOKE ALL ON FUNCTION public.exclusion_person_key(uuid,text,text,text),public.exclusion_record_key(text,jsonb),public.exclusion_clearance_keys(),public.exclusion_forget_on_confirm() FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON COLUMN public.exclusion_clearances.person_key IS 'DEPRECATED after rollback; retained for review';
COMMENT ON COLUMN public.exclusion_clearances.record_key IS 'DEPRECATED after rollback; retained for review';
