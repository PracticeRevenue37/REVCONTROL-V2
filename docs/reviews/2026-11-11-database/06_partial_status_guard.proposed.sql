-- PROPOSED ONLY; enum migration must already be committed. No historical runs updated.
CREATE OR REPLACE FUNCTION public.audit_run_partial_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('complete','qa_pending') AND (
    EXISTS(SELECT 1 FROM public.engine_jobs WHERE run_id=NEW.id AND status='failed') OR
    EXISTS(SELECT 1 FROM public.audit_job_runs WHERE run_id=NEW.id AND kind='engine' AND status='failed')
  ) THEN
    NEW.status := 'partial';
    INSERT INTO public.audit_log(org_id,action,entity,entity_id)
    VALUES(NEW.org_id,'audit_marked_partial','audit_runs',NEW.id);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.audit_run_partial_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.audit_run_partial_guard() TO service_role;
CREATE TRIGGER audit_run_partial_guard BEFORE UPDATE OF status ON public.audit_runs
FOR EACH ROW EXECUTE FUNCTION public.audit_run_partial_guard();

CREATE OR REPLACE FUNCTION public.run_hold_reason(p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$;

-- Current queue failure behavior stays failed; engines/calculators/retries are untouched.
