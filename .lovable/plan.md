# Appendix snapshot — proposal only

## Code plan
- Default-OFF `report_appendix_snapshot` switch using existing Product switches.
- Capture full denial/underpayment rows once per exact published report ID/version in the publication transaction. Snapshot errors abort publication. Existing engines, math, RLS and publication side effects stay unchanged.
- Update portal Report, AdminReport, shared RcmPrintCopy/web appendix reads and CSV downloads to pass report ID/run/version and validate the returned envelope. Preserve Free/PHI/step-up/history/withdrawal rules, masking and audit logging.
- Server PDF replaces its missing bundle dependency with exact-version user-authorized report and appendix reads, using the existing host/fonts/shared renderer. Never use browser amounts or privileged reads to bypass access.
- Full frozen lists remain authoritative, including empty lists. Existing unsnapshotted versions explicitly use `legacy_live` until a new version is republished. Keep Appendix B top 25 and its full-list CSV note.
- Extend role matrix and synthetic tests for v1 stability after source mutation, v2 recapture, empty/legacy lists, held release, capture rollback, plan/tenant/history refusal, print parity and undo.

## SQL and undo
Full proposals below and in `docs/reviews/2026-11-16-appendix-snapshot/`. Additional acceptance/deployment checklist is in its PLAN.md.
Undo removes capture and read functions after callers are reverted; preserves frozen evidence and its update guard. No existing function or policy is overwritten.

## Blockers and risks
No application changes, SQL execution, activation or publication. No tests run: proposal only; isolated TEST database unavailable.
Snapshots hold PHI (claim refs/DOS); activation requires audited integration with the approved 90-day retention lifecycle, ensuring expired/deleted snapshots cannot become live fallback. Retention implementation is not included here. RESTRICT prevents accidental report deletion.
100,000-row capture speed/memory must pass isolated testing before synchronous capture on Tiny is approved. Legacy-live fallback explicitly changes the earlier PDF constraint for unsnapshotted versions only; historical fidelity remains unprovable for them. Republish still has existing email/ledger/webhook side effects; no republish is performed or proposed as automatic backfill.

## Proposed SQL
```sql
-- PROPOSAL ONLY: not applied. Requires disposable TEST acceptance and separate go.
BEGIN;
SET LOCAL lock_timeout = '5s';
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
GRANT ALL ON public.report_appendix_snapshots TO service_role;
REVOKE ALL ON public.report_appendix_snapshots FROM PUBLIC, anon, authenticated, sandbox_exec;
ALTER TABLE public.report_appendix_snapshots ENABLE ROW LEVEL SECURITY;
-- No client policies: reads occur only through the guarded owner-executed RPC.

-- Exact existing appendix projections, without calling the interactive export RPC.
-- No new engine math: these expressions are copied from report_appeal_list.
CREATE FUNCTION public.report_appendix_live_rows(p_run uuid, p_org uuid, p_kind text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.audit_runs WHERE id=p_run AND org_id=p_org) THEN
    RAISE EXCEPTION 'Forbidden' USING errcode='42501';
  END IF;
  IF p_kind='underpayments' THEN
    SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.expected DESC, q.claim_number, q.dos, q.cpt), '[]'::jsonb) INTO result FROM (
      SELECT l.claim_number, l.dos, l.cpt, array_to_string(l.modifiers, ',') AS modifiers,
        py.name AS payer, l.charge AS billed, l.allowed, l.paid,
        (d->>'e')::numeric AS expected, round((d->>'e')::numeric-l.allowed, 2) AS variance,
        null::text AS denial_category, null::date AS appeal_deadline
      FROM public.findings f CROSS JOIN LATERAL jsonb_array_elements(f.evidence->'line_detail') d
      JOIN public.v_audit_lines l ON l.line_id=(d->>'id')::uuid
      LEFT JOIN public.payers py ON py.id=l.payer_id
      WHERE f.run_id=p_run AND f.engine='underpayment'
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
      WHERE f.run_id=p_run AND f.engine='denials' AND f.category='recoverable'
    ) q;
  ELSE RAISE EXCEPTION 'Invalid appendix kind' USING errcode='22023';
  END IF;
  RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION public.report_appendix_live_rows(uuid,uuid,text)
  FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;

CREATE FUNCTION public.capture_report_appendix() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF NEW.published_at IS NULL OR NEW.withdrawn_at IS NOT NULL OR NEW.hold_reason IS NOT NULL THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.published_at IS NOT NULL THEN RETURN NEW; END IF;
  END IF;
  IF NOT public.feature_enabled('report_appendix_snapshot',NEW.org_id) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.audit_runs WHERE id=NEW.run_id AND org_id=NEW.org_id) THEN
    RAISE EXCEPTION 'Report appendix scope mismatch' USING errcode='42501';
  END IF;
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
LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
  RAISE EXCEPTION 'Frozen report appendix cannot be changed' USING errcode='55000';
END $fn$;
REVOKE ALL ON FUNCTION public.report_appendix_snapshot_immutable()
  FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;
CREATE TRIGGER report_appendix_snapshot_immutable BEFORE UPDATE ON public.report_appendix_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.report_appendix_snapshot_immutable();
-- DELETE is privileged retention work only; no cascading deletion or browser grant.

CREATE FUNCTION public.report_appendix_for_version(p_report uuid,p_run uuid,p_version integer,p_kind text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE r public.reports; s public.report_appendix_snapshots; rows jsonb; source text;
BEGIN
  IF p_kind NOT IN ('denials','underpayments') OR p_kind IS NULL THEN
    RAISE EXCEPTION 'Invalid appendix kind' USING errcode='22023';
  END IF;
  PERFORM public.security_require_step_up();
  SELECT * INTO r FROM public.reports WHERE id=p_report AND run_id=p_run AND version=p_version;
  IF r.id IS NULL OR NOT public.report_release_visible(r.id) THEN
    RAISE EXCEPTION 'Forbidden' USING errcode='42501';
  END IF;
  IF r.unpublished_at IS NOT NULL AND NOT public.feature_enabled('report_history',r.org_id) THEN
    RAISE EXCEPTION 'Forbidden' USING errcode='42501';
  END IF;
  IF public.report_locked_for_caller(r.org_id) THEN
    RAISE EXCEPTION 'Appendix unavailable on this plan' USING errcode='42501';
  END IF;
  SELECT * INTO s FROM public.report_appendix_snapshots WHERE report_id=r.id;
  IF FOUND THEN
    IF s.run_id<>r.run_id OR s.org_id<>r.org_id OR s.version<>r.version THEN
      RAISE EXCEPTION 'Report appendix scope mismatch' USING errcode='42501';
    END IF;
    rows:=CASE WHEN p_kind='denials' THEN s.denials ELSE s.underpayments END;
    source:='snapshot';
  ELSE
    rows:=public.report_appendix_live_rows(r.run_id,r.org_id,p_kind);
    source:='legacy_live';
  END IF;
  INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),r.org_id,'view_report_appendix_'||p_kind||'_'||source,'reports',r.id);
  RETURN jsonb_build_object('report_id',r.id,'run_id',r.run_id,'version',r.version,'source',source,'rows',rows);
END $fn$;
REVOKE ALL ON FUNCTION public.report_appendix_for_version(uuid,uuid,integer,text)
  FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;
GRANT EXECUTE ON FUNCTION public.report_appendix_for_version(uuid,uuid,integer,text) TO authenticated;
-- No flag row is inserted: absent flag remains OFF; enable separately after acceptance.
COMMIT;
```

## Proposed undo
```sql
-- PROPOSAL ONLY: roll application callers back first; no evidence is deleted.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TRIGGER IF EXISTS a_report_appendix_capture ON public.reports;
DROP FUNCTION IF EXISTS public.capture_report_appendix();
DROP FUNCTION IF EXISTS public.report_appendix_for_version(uuid,uuid,integer,text);
DROP FUNCTION IF EXISTS public.report_appendix_live_rows(uuid,uuid,text);
-- Keep frozen rows and their immutable-update trigger for forensic evidence.
-- The table remains RLS-enabled and inaccessible to all client roles.
REVOKE ALL ON public.report_appendix_snapshots FROM PUBLIC, anon, authenticated, sandbox_exec;
-- No report, finding, ledger, email, existing function, existing policy or flag is changed.
COMMIT;
```
