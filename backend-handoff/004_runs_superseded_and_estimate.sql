-- Items 7 and 8: running estimate for in-review runs; mark older runs for the same period as superseded.
ALTER TABLE public.audit_runs ADD COLUMN IF NOT EXISTS superseded_by uuid REFERENCES public.audit_runs(id);
CREATE OR REPLACE FUNCTION public.mark_superseded() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'complete' AND (OLD.status IS DISTINCT FROM 'complete') THEN
    UPDATE audit_runs SET superseded_by = NEW.id
    WHERE org_id = NEW.org_id AND id <> NEW.id AND tier = NEW.tier AND status = 'complete'
      AND period_start = NEW.period_start AND period_end = NEW.period_end AND superseded_by IS NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS audit_runs_superseded ON public.audit_runs;
CREATE TRIGGER audit_runs_superseded AFTER UPDATE OF status ON public.audit_runs FOR EACH ROW EXECUTE FUNCTION public.mark_superseded();
-- One-time backfill for existing duplicates (keep the latest finished run current):
UPDATE public.audit_runs r SET superseded_by = c.id FROM LATERAL (
  SELECT id FROM public.audit_runs x WHERE x.org_id = r.org_id AND x.tier = r.tier AND x.status = 'complete'
    AND x.period_start = r.period_start AND x.period_end = r.period_end ORDER BY x.finished_at DESC NULLS LAST LIMIT 1) c
WHERE r.status = 'complete' AND c.id <> r.id AND r.superseded_by IS NULL;
-- Item 7: in-review runs already hold totals->'headline_usd' once scoring ends; the portal should show
-- "$X (in review)" when status in ('qa_pending','awaiting_notes') and totals->>'headline_usd' is present.
-- No engine change is needed; existing RLS on audit_runs already limits rows to the practice.
