-- PROPOSED ONLY. New private idempotency receipts; do not delete/rewrite historical audit rows.
CREATE TABLE public.report_view_receipts (
  actor_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  report_id uuid NOT NULL,
  org_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(actor_id,visit_id,report_id)
);
GRANT ALL ON public.report_view_receipts TO service_role;
ALTER TABLE public.report_view_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY report_view_receipts_service ON public.report_view_receipts
FOR ALL TO service_role USING(true) WITH CHECK(true);
-- No anon/authenticated table access; only the verified function writes receipts.
CREATE OR REPLACE FUNCTION public.log_report_view_once(p_report uuid,p_visit uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE r public.reports; inserted integer;
BEGIN
  IF auth.uid() IS NULL OR p_visit IS NULL OR NOT public.security_session_valid() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
  END IF;
  SELECT * INTO r FROM public.reports WHERE id=p_report;
  IF r.id IS NULL OR NOT public.can_see_phi(r.org_id) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
  END IF;
  IF NOT public.report_release_visible(r.id) OR r.unpublished_at IS NOT NULL OR
     public.run_hold_reason(r.run_id) IS NOT NULL THEN
    RAISE EXCEPTION 'Report unavailable' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.report_view_receipts(actor_id,visit_id,report_id,org_id)
  VALUES(auth.uid(),p_visit,r.id,r.org_id) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted=ROW_COUNT;
  IF inserted=1 THEN
    INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),r.org_id,'view_report','reports',r.id);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.log_report_view_once(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.log_report_view_once(uuid,uuid) TO authenticated;
-- Historical versions: separate authorized history-view logging remains intact.
-- Client uses one visit UUID per actual page opening; retry/re-render keeps it, new visit renews it.
-- Switch all report-view callers together; legacy log_event remains for other audited actions.
