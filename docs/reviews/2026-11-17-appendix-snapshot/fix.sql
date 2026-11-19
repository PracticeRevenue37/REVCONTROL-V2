-- PROPOSAL ONLY. No backfill; keep the flag OFF pending retention and isolated acceptance.
CREATE TABLE public.report_appendix_snapshots (
  report_id uuid PRIMARY KEY REFERENCES public.reports(id) ON DELETE RESTRICT,
  run_id uuid NOT NULL,
  org_id uuid NOT NULL,
  version integer NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  denials jsonb NOT NULL,
  underpayments jsonb NOT NULL,
  CHECK (jsonb_typeof(denials) = 'array'),
  CHECK (jsonb_typeof(underpayments) = 'array')
);
GRANT SELECT ON public.report_appendix_snapshots TO service_role;
REVOKE ALL ON public.report_appendix_snapshots FROM PUBLIC, anon, authenticated, sandbox_exec;
ALTER TABLE public.report_appendix_snapshots ENABLE ROW LEVEL SECURITY;
-- No client policies: reads occur only through the guarded owner-executed RPC.

-- Exact existing appendix projections, without calling the interactive export RPC.
-- No new engine math: these expressions are copied from report_appeal_list.
CREATE FUNCTION public.report_appendix_live_rows(p_run uuid, p_org uuid, p_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $fn$
DECLARE result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.audit_runs WHERE id=p_run AND org_id=p_org) THEN
    RAISE EXCEPTION 'Forbidden' USING errcode='42501';
  END IF;
  IF p_kind='underpayments' THEN
    SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.variance DESC, q.claim_number, q.dos, q.cpt), '[]'::jsonb) INTO result FROM (
      SELECT l.claim_number, l.dos, l.cpt, array_to_string(l.modifiers, ',') AS modifiers,
        py.name AS payer, l.charge AS billed, l.allowed, l.paid,
        (d->>'e')::numeric AS expected, round((d->>'e')::numeric-l.allowed, 2) AS variance,
        null::text AS denial_category, null::date AS appeal_deadline
      FROM public.findings f CROSS JOIN LATERAL jsonb_array_elements(f.evidence->'line_detail') d
      JOIN public.v_audit_lines l ON l.line_id=(d->>'id')::uuid
      LEFT JOIN public.payers py ON py.id=l.payer_id
      WHERE l.org_id=p_org AND f.run_id=p_run AND f.engine='underpayment'
    ) q;
  ELSIF p_kind='denials' THEN
    SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.dos, q.claim_number, q.cpt), '[]'::jsonb) INTO result FROM (
      SELECT l.claim_number, l.dos, l.cpt, array_to_string(l.modifiers, ',') AS modifiers,
        py.name AS payer, l.charge AS billed, l.allowed, l.paid,
        public.line_expected_allowed(p_org,l.payer_id,l.cpt,l.units,l.charge) AS expected,
        null::numeric AS variance, l.denial_category, l.appeal_deadline
      FROM public.findings f CROSS JOIN LATERAL jsonb_array_elements_text(f.evidence->'line_ids') i
      JOIN public.v_audit_lines l ON l.line_id=i::uuid
      LEFT JOIN public.payers py ON py.id=l.payer_id
      WHERE l.org_id=p_org AND f.run_id=p_run AND f.engine='denials' AND f.category='recoverable'
    ) q;
  ELSE RAISE EXCEPTION 'Invalid appendix kind' USING errcode='22023';
  END IF;
  RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION public.report_appendix_live_rows(uuid,uuid,text)
  FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;

CREATE FUNCTION public.capture_report_appendix() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $fn$
BEGIN
  IF NEW.published_at IS NULL OR NEW.withdrawn_at IS NOT NULL OR NEW.hold_reason IS NOT NULL THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.published_at IS NOT NULL THEN RETURN NEW; END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.audit_runs
                 WHERE id=NEW.run_id AND org_id=NEW.org_id AND tier=1) THEN RETURN NEW; END IF;
  IF NOT public.feature_enabled('report_appendix_snapshot',NEW.org_id) THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE id=NEW.org_id AND phi_purged_at IS NOT NULL)
    THEN RAISE EXCEPTION 'Report appendix unavailable' USING errcode='42501'; END IF;
  INSERT INTO public.report_appendix_snapshots(report_id,run_id,org_id,version,denials,underpayments)
    VALUES(NEW.id,NEW.run_id,NEW.org_id,NEW.version,
      public.report_appendix_live_rows(NEW.run_id,NEW.org_id,'denials'),
      public.report_appendix_live_rows(NEW.run_id,NEW.org_id,'underpayments'));
  INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),NEW.org_id,'report_appendix_snapshot_saved','reports',NEW.id);
  RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.capture_report_appendix()
  FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;
-- Runs before the existing alphabetical AFTER publication triggers, in the same transaction.
-- Any capture failure aborts publication, including its database-side effects.
CREATE TRIGGER a_report_appendix_capture AFTER INSERT OR UPDATE OF published_at ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.capture_report_appendix();

CREATE FUNCTION public.report_appendix_snapshot_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $fn$
BEGIN
  RAISE EXCEPTION 'Frozen report appendix cannot be changed' USING errcode='55000';
END $fn$;
REVOKE ALL ON FUNCTION public.report_appendix_snapshot_immutable()
  FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;
CREATE TRIGGER report_appendix_snapshot_immutable BEFORE UPDATE ON public.report_appendix_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.report_appendix_snapshot_immutable();
-- DELETE is privileged retention work only; no cascading deletion or browser grant.

CREATE FUNCTION public.report_appendix_for_version(p_report uuid,p_run uuid,p_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $fn$
DECLARE r public.reports; s public.report_appendix_snapshots; source text;
BEGIN
  PERFORM public.security_require_step_up();
  SELECT rep.* INTO r FROM public.reports rep
    JOIN public.audit_runs a ON a.id=rep.run_id AND a.org_id=rep.org_id AND a.tier=1
    JOIN public.organizations o ON o.id=rep.org_id AND o.phi_purged_at IS NULL
    WHERE rep.id=p_report AND rep.run_id=p_run AND rep.version=p_version;
  IF r.id IS NULL OR public.report_release_visible(r.id) IS NOT TRUE
    OR public.plan_allows('report_details') IS NOT TRUE
    OR public.report_locked_for_caller(r.org_id) THEN
    RAISE EXCEPTION 'Appendix unavailable' USING errcode='42501';
  END IF;
  IF (r.unpublished_at IS NOT NULL OR EXISTS (
    SELECT 1 FROM public.reports n WHERE n.run_id=r.run_id AND n.org_id=r.org_id
      AND n.published_at IS NOT NULL AND n.version>r.version
  )) AND public.feature_enabled('report_history',r.org_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'Appendix unavailable' USING errcode='42501';
  END IF;
  SELECT * INTO s FROM public.report_appendix_snapshots WHERE report_id=r.id;
  IF FOUND THEN
    IF (s.run_id,s.org_id,s.version) IS DISTINCT FROM (r.run_id,r.org_id,r.version) THEN
      RAISE EXCEPTION 'Report appendix scope mismatch' USING errcode='42501';
    END IF;
    source:='snapshot';
  ELSE
    s.denials:=public.report_appendix_live_rows(r.run_id,r.org_id,'denials');
    s.underpayments:=public.report_appendix_live_rows(r.run_id,r.org_id,'underpayments');
    source:='legacy_live';
  END IF;
  INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),r.org_id,'view_report_appendix_'||source,'reports',r.id);
  RETURN jsonb_build_object('report_id',r.id,'run_id',r.run_id,'version',r.version,
    'source',source,'denials',s.denials,'underpayments',s.underpayments);
END $fn$;
REVOKE ALL ON FUNCTION public.report_appendix_for_version(uuid,uuid,integer)
  FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;
GRANT EXECUTE ON FUNCTION public.report_appendix_for_version(uuid,uuid,integer) TO authenticated;
