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
