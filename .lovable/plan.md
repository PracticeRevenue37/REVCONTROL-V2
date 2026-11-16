# Frozen report appendices — proposal only

## Outcome
Capture every denial and underpayment appendix row against the exact published report ID/version. Web, browser print, server PDF and report CSVs share that version-bound read. Existing versions without a snapshot use live data until a **new version** is republished; they are never backfilled from today's mutable data. Empty snapshots are valid and must never trigger live fallback.

## SQL and rollback
Full proposed SQL: `docs/reviews/2026-11-16-appendix-snapshot/fix.sql`.
Full evidence-preserving undo: `docs/reviews/2026-11-16-appendix-snapshot/undo.sql`.
Neither has been executed or placed in applied migrations. No existing RLS, engine, audit dollar calculation or publication predicate is replaced. The new table has RLS with no client policies, grants service_role only, and explicitly revokes PUBLIC, anon, authenticated and sandbox_exec. Authenticated callers use a narrow SECURITY DEFINER RPC with session/two-step, PHI, publication, plan and history checks.

## Code plan — not implemented
1. Register `report_appendix_snapshot` in the existing Product switches registry, default OFF. Use existing reviewed flag controls; no automatic activation. While OFF, no new capture; previously captured snapshots still remain authoritative.
2. Keep capture at the reports publication transaction boundary using the proposed trigger, covering immediate INSERT and held-report NULL-to-published UPDATE. No page-load capture, no backfill, no queue that can publish before its snapshot exists. Existing publication side effects are unchanged. Snapshot failure aborts publication.
3. `src/pages/portal/Report.tsx`: pass the selected report ID/run/version into appendix and print reads. CSV export uses the same frozen full lists, retaining current masking and underpayment labels. Old unrelated operational `report_appeal_list` callers are not rewritten.
4. `src/pages/admin/AdminReport.tsx` and `src/components/report-rcm/RcmPrintCopy.tsx`: pass exact report identity; validate the RPC envelope; preserve step-up and download logging. Fetch immutable report payload by that identity rather than trusting a stale browser payload. Preserve displayed error handling; never silently print an empty appendix on a denied/failed read.
5. Web report presentation (`src/components/report/ReportView.tsx` and the existing RCM presentation): use these same rows where appendices are rendered; no restyling or new copy. Freeze full lists, not only a displayed page. Keep Appendix B top 25, its full-CSV note, and existing sort/presentation in `src/lib/report-to-rcm.ts`.
6. `src/backend/fns/report-pdf.server.ts`: preserve existing authenticated handler, bundled fonts, host and `server_report_pdf` OFF switch. Replace the currently missing `report_pdf_bundle` dependency with an authorized exact-version report read and the two appendix RPC reads on the **user-scoped** client, followed by the existing shared renderer. Validate identity across payload/appendices; keep download audit evidence. Never accept browser numbers or use a privileged client to bypass guards. For legacy versions only, accept explicit `legacy_live` source; new frozen versions may not fall back after a read/validation failure.
7. Extend `tests/sql/role_isolation_matrix.sql`, plus isolated snapshot tests and existing report/PDF tests. Record adopted architecture in AGENTS.md only after implementation approval. Apply one complete numbered migration with identical source mirror only after backup, acceptance and separate SQL go.

## Acceptance checklist — synthetic TEST copy only
- [ ] Publish v1, mutate source claims/remits/findings/fee schedule; v1 rows and web/PDF/CSV remain byte-equivalent, including numeric amounts.
- [ ] Republish v2; capture changed appendix rows without rewriting v1; historical access obeys existing history and withdrawal gates.
- [ ] Pre-existing report without snapshot returns `legacy_live`; an empty frozen list returns `snapshot` with zero rows.
- [ ] Held report captures only on release; capture failure rolls back report insertion/release and transactional ledger/outbox/webhook changes. No engine rerun.
- [ ] Cross-tenant, Free, sales, unassigned coder, group/partner summary-only, anonymous, sandbox_exec and expired/no-step-up sessions cannot read rows. Authorized practice/admin/assigned-coder behavior follows current PHI guards.
- [ ] PUBLIC/anon/authenticated/sandbox_exec have no table privileges; direct UPDATE refused even for service_role; unknown kinds/version mismatch denied.
- [ ] Audit-log rows contain fixed action codes/identifiers only; no PHI or numbers in logs/email/AI.
- [ ] Test simultaneous publication and 100,000-row snapshot speed/memory in the disposable copy before approving synchronous aggregation on Tiny. If too slow, return for a queue/staging design review, not a partial publication shortcut.
- [ ] Test undo after reverting callers: evidence preserved, capture stopped, existing code operates normally.
- [ ] Browser print/server PDF/web totals, headings, top-25 note, Unicode and all three themes/widths unchanged.

## Risks and deliberate limits
- New snapshots contain claim references and DOS: they are PHI, not permanent numeric-only report aggregates. Before activation, integrate deletion into the **existing approved 90-day PHI lifecycle** with audited service-only removal. Do not enable while this lifecycle is unverified. After authorized deletion, publication visibility must prevent rereading/fallback to retained PHI; the present proposal does not implement retention or restart purges.
- The RESTRICT report FK prevents report deletion until authorized snapshot cleanup; this is deliberate preservation, not an automatic CASCADE.
- Your legacy-live fallback explicitly supersedes the earlier server-PDF no-live-fallback constraint **only for versions without snapshots**. It cannot guarantee historical appendix fidelity for those versions.
- Republishing currently has existing ledger, email and enterprise publication side effects; this proposal does not perform republishing or change them. Do not mass-republish to backfill.
- Direct deletion by service_role remains possible for authorized retention; it is a trusted privileged role, not a client-access path. No new secrets or schedules.
- Snapshot aggregation is synchronous within the existing publication job; its 100,000-row load acceptance is mandatory. No performance claim yet.
- SQL uses live read-only inspected projections/guards but is not executed, parsed by PostgreSQL, or integration-tested. The disposable test database remains unavailable. No app code, database rows/settings, emails, ledger entries or publication changed.

## Full proposed SQL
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

## Full proposed undo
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
