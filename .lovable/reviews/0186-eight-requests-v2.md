# 0186 v2 — Sir Tauseef's eight requests

**Review only — not applied or built.** Fiza supplied approval of the eight requirements on 1 December 2026, 16:06 UTC, but explicitly requested SQL/code/test review before execution. `uploads.accept_real=false` was checked read-only. No undo, audit run, upload, switch change or publication was performed.

## Complete SQL

The complete block is in `docs/0186_EIGHT_REQUESTS_PROPOSED_V2.sql`, including the transaction, all function bodies, grants, new-table policies, postchecks, role-isolation ACL assertions and a **commented, non-destructive undo**. It is deliberately outside either applied migration directory. A later approved application must submit this complete SQL once and mirror the tool-created migration byte-for-byte; do not create an empty migration or pre-apply fragments.

### Scope and safeguards
- Add nullable verified filing/appeal dates, tri-state submission-proof/waiver evidence and server-owned attribution to `denials`; do not backfill unknown evidence.
- Add explicit appeal reviewer/time to `appeals`; ordinary creation/status changes do not imply review. Letter/category/attachment edits invalidate review.
- Add nullable source posting-date/poster/reason fields to `remits`; do not substitute uploader, upload date or generic reason.
- Add immutable roster JSON to `baa_acceptance_details` for **new** acceptances only. Existing signed rows/PDFs stay unchanged.
- Add one `adjustment_line_reviews` table for per-CAS corrective actions; existing remit-level reviews remain retained and are not guessed onto individual CAS lines. Authenticated users receive SELECT only under session/own-organization PHI rules; writes are guarded RPC-only.
- `changes_0186` and `adjustments_log` are proposed ON for Test organizations and OFF for real ones. Private helpers require `is_test AND master enabled`; the adjustment helper also requires `adjustments_log enabled`. Null/missing flags fail closed. Client RPCs authorize the viewer and use these server gates, not generic rollout percentages. Both legacy adjustment endpoints get the same Test-only boundary so old callers cannot bypass it.
- No existing RLS policy, engine, rule/check, recovery eligibility, numeric calculation, saved report or signed BAA is replaced. No direct authenticated write grant is added to an existing table. All mutable evidence/review/reversal actions append fixed action codes to the existing hash-chain audit log, without names, letter text or reasons.
- New workbench v2 preserves the live workbench's monetary expressions; an `included_in_legacy_totals` marker keeps newly visible expired/non-template rows out of existing summary totals. The original workbench remains staff-only and unchanged.
- Live baseline hashes are embedded; application refuses if the four captured function definitions have changed. Original BAA acceptance checks are copied into the new Test-only roster RPC: service caller, verified owner/account email, valid NPI/TIN, legal hash, consent, IP, pinned version, server time and audit entry are retained.
- Undo disables Test additions and restores the two original adjustment functions. New evidence columns/table and signed rosters remain for retention; it is intentionally **not** a destructive schema rollback.

## Seven v2 corrections (16:19 UTC) — review only
1. **Default grants cleared:** `adjustment_line_reviews` now revokes ALL from PUBLIC, anon and authenticated before granting authenticated SELECT and service-role ALL. No direct authenticated write privilege remains, even under broad creator default privileges.
2. **FORCE RLS owner proof:** the existing hosted reversal owner is `postgres`, with `rolbypassrls=true` and `rolsuper=false` (read-only catalog check). V2 checks the new function owner's BYPASSRLS/superuser **and** required table/row-lock privileges before COMMIT; otherwise the entire migration fails. No owner-only or broad write policy is added. In the isolated proof, the exact new reversal function was owned by a non-superuser BYPASSRLS role: authenticated invocation inserted a row, read it back, then updated the same row and read it back; direct authenticated table UPDATE was refused. The first non-superuser fixture omitted UPDATE privilege on remits, required by `SELECT FOR UPDATE`; that fixture privilege was corrected to match the hosted owner, and the proof reran successfully. No hosted grants changed.
3. **Adjustment exclusions and exemptions:** PR and OA-23 rows are excluded from the shared adjustment builder and totals, rather than mixed into write-offs. CO-253 never receives a wrong-write-off warning. CO-45 within the uploaded schedule receives no wrong-write-off warning. The legacy read endpoint now projects the same per-CAS builder/exclusions with its original return shape, so old callers cannot retain the first-CARC/aggregate mismatch. Isolated fixture: PR 15 + OA-23 25 + CO-253 2 + CO-45 20 + CO-97 30 → **3 adjustment rows, total 52**, with no warning on CO-253 or in-schedule CO-45.
4. **Internal staff gate:** `changes_0186_enabled` accepts a valid session plus membership, `is_admin()`, or `is_internal_reviewer() AND can_manage_actions`. The underlying Test-only master stays unchanged. An isolated admin with the membership branch deliberately false still received the Test gate without throwing. This does not widen the staff workbench to practice users.
5. **Single-remit verification:** the builder accepts optional remit/index arguments; reversal saving passes the selected remit/index, filters the remits primary key before joins, and compares that row's fingerprint. It does not build every adjustment for the organization. Paging callers still use the organization-wide default.
6. **Admin Payer deadlines screen proposed:** the existing engine settings editor can edit rows but cannot create these missing arbitrary keys. Add a Payer deadlines tab in `src/pages/admin/EngineSettings.tsx` with practice/payer selection and optional filing/appeal days, displaying Unknown when absent. It calls the new `admin_set_payer_deadlines_0186`, which requires admin, fresh step-up and a Test-gated payer. Only user-submitted values are upserted to `hygiene.filing_limit_days.payer.<id>` / `appeals.deadline_days.payer.<id>`; explicit Unknown clears that payer key. Append a fixed `payer_deadlines_updated` hash-chain audit action. **No deadline values or setter calls are seeded in the migration, and no values were entered in this review.** Existing type defaults/engine rules remain unchanged.
7. **Mandatory pre-COMMIT rollback probes:** full v2 contains a denial UPDATE, appeal UPDATE and existing-path BAA INSERT on freshly created **synthetic, real-classified (`is_test=false`)** fixtures. Only an existing Az Family Health Test-owner identity is temporarily associated inside the rollback subtransaction; no managed Auth rows are inserted or updated. The original affiliation, all fixtures, queued email/CRM/conversion records and probe audit entries roll back. The existing deferred BAA completeness guard is forced before rollback. Any unexpected error propagates and aborts the entire migration; no skipped/error-swallowing success path. The block is inside the same apply transaction, before COMMIT. All three probes and their cleanup passed locally with the exact proposed triggers and original BAA acceptance function. **They have not run on the hosted database; those mandatory application-time probes remain pending approval.**

All other request scope, engine expressions, existing policies, original BAA legal/consent/time checks and the commented non-destructive undo are unchanged. The full v2 SQL is a new versioned proposal, not a migration applied to the hosted database.

## Code change list — not implemented

| # | Current state and smallest proposed change | Files/flows |
|---|---|---|
| 1 | **Already exact:** “Upload your contracted rates or fee schedule (Excel or CSV). You don't need to upload the full payer contract.” Keep the shared note and no PDF promise. No SQL or duplicate copy needed. | `src/lib/upload-templates.ts`; check Upload Center/onboarding reuse |
| 2 | Extend shared guidance to five mutually exclusive actions; consume verified dates/proof/waiver and payer type from staff workbench v2. Add nullable evidence editors and audited save; unknown is not false. Show all denied rows, including expired/not-started/no-template rows. Keep estimates and summaries from the existing eligible cohort. | `src/lib/denial-action.ts`, `src/components/appeals/AppealsWorkbench.tsx`, current denial-detail/recommendation consumers, `src/lib/api.ts` dispatch if required |
| 3 | Keep `/app/claims` as Claim scrubber. For Test organizations, move Claims recovery to `/app/claims-recovery` and redirect `/app/recovery` there; real organizations retain the old route until approval. New route reuses the identical recovery page and auth/plan guards. Register both paths with existing recovery plan enforcement by canonicalizing the new path in code to the existing plan key; no plan SQL change. | `src/routes/app.recovery.tsx`, new `src/routes/app.claims-recovery.tsx`, `src/components/layout/PortalLayout.tsx`, `src/lib/plans.ts`, shared route/plan guard and recovery links/tours; `RecoveryLedger.tsx` only if a stale heading remains |
| 4 | Add an explicit Review action for authorized internal admin/coder, using `appeal_review_0186`. Show the exact certified label only with actual reviewed-by/time, active internal reviewer and both recorded certifications. Otherwise keep the existing ordinary label. No automatic review from generation, creation or status changes. Keep Tier 2 `qa_reviews` unchanged. | `AppealsWorkbench.tsx`, staff/practice letter DTOs and certification display; existing staff certification administration unchanged |
| 5 | Practice owners/members get a narrow own-practice letter list and draft editor, not staff workbench/appeal management. Reuse existing draft-only audited edit RPC. Extend only validated own-letter readiness/download actions in the existing server handler, retaining fresh step-up, disclosure checks and download logging. Put Patient, claim ID, DOS, payer, denied amount, code/reason and a 2–3 sentence statement in a dispute box on page 1. Decrypt names only in the protected server source/download path. Preserve the five requested templates, number/placeholders checks, payer binding, transient identity and signature grouping. Measure the final PDF after all fields are filled: 1–2 pages allowed; >2 or a page-1 box that cannot fit blocks download with **“Shorten to 2 pages”**. Never truncate text; reject the entire ZIP if any selected letter exceeds the limit. Patient identifiers never enter AI prompts. | `src/routes/app.appeals.tsx`, `AppealsWorkbench.tsx` or a small letter-only view, `CorrespondenceModal.tsx`, `src/backend/fns/appeals.server.ts`, `src/lib/appeals/letters.ts`, `correspondence.ts`; existing service registry/role guard only for these narrow actions |
| 6 | Read source posting date, poster and reason only where present, at remit/CAS level; unknown remains “Unknown”. Retain one amount per CAS and stable index/fingerprint; do not attach the first CARC to the aggregate. Legacy unpaired amounts get one Unknown-code row. Exclude fee-schedule benchmark metadata from adjustments. Page/filter on the server across the full 12 months; no 2,000-row cap. Use a masked patient reference. Compare actual posting date with verified denial dates or explicitly configured payer-specific deadlines; no current-day or 90/365 fallback. Unknown source dates remain visible in a separate Unknown-date cohort, not represented as proven in-period postings. Exclude PR and OA-23 from the adjustment rows/totals; exempt CO-253 and in-schedule CO-45 from wrong-write-off warnings. Add the admin Payer deadlines tab and authenticated, fresh-step-up setter for explicit user-entered payer days; seed no values. Add per-CAS reversal marking with a bounded corrective action, no posting/financial mutation. | `src/backend/fns/parse-file.server.ts`, `src/components/adjustments/AdjustmentsLog.tsx`, `src/lib/adjustments-log.ts`, `src/routes/app.adjustments.tsx`, `PortalLayout.tsx`, `src/pages/admin/EngineSettings.tsx`, Product switches/Plans & limits feature mapping |
| 7 | For new Test BAA signings, collect provider and each staff member's first/last name outside canonical legal text. Validate bounded roster on browser and server; explicit empty staff roster is allowed only when the practice declares no staff. Use `baa_accept_roster_0186` once so consent/agreement/details/roster/audit commit together. Do not append a roster later or regenerate existing signed PDFs. Real organizations use the unchanged signing path until separate approval. No payer list exists in the current signing form; keep the separate Payers page. | `src/pages/portal/Baa.tsx`, `src/backend/fns/baa-download.server.ts`, `src/lib/baa-signature.ts`; retained PDF/download/legal-text modules unchanged |
| 8 | Profile/onboarding already saves monthly/yearly patient volume. Add those existing two fields beside the BAA signing step (currently absent there), outside the legal text, reusing existing validation/save. Do not derive yearly from monthly or save volume inside the agreement. | `Baa.tsx`, `PracticeProfileForm.tsx` shared validation/fields, `src/pages/portal/Onboarding.tsx`; no SQL |

### Recommendation precedence
1. A verified expired appeal deadline → Adjustment required; verified expired filing deadline with verified absent submission proof → Adjustment required.
2. Any evidence relevant to the contemplated action that is unknown → Needs review. A CARC or unchecked attachment alone does not verify a deadline or absence of proof.
3. Non-covered + verified signed waiver → Bill patient; verified absent waiver → Adjustment required; unknown waiver → Needs review. GA provides positive waiver evidence only for traditional Medicare (`payer_type=medicare`), never Medicare Advantage/Medicaid/commercial/unknown. Explicit contradictory evidence requires Needs review.
4. Supported missing/coding information with verified applicable time window → Corrected claim; other supported appeal situations with verified open appeal window → Appeal. Timely-filing appeal additionally requires positive submission proof. One action and one short evidence-based reason per denied row; no dollar/engine changes.

## Test plan — to run only after SQL/code go

### SQL and access isolation
Extend `tests/sql/role_isolation_matrix.sql` and add an isolated 0186 fixture. Use generator-only practices A/B (Test), C (real-classified synthetic), verified synthetic sessions, assigned/unassigned coders, admin, sales, group/partner users and anon; rollback every probe. **Never use the shared live database as a test fallback.**

| Operation | Allowed | Must be refused |
|---|---|---|
| New client gate/read | Own Test org practice roles; authorized internal roles as appropriate | Anon, expired/no session, cross-org; real-org feature evaluates false |
| Staff workbench v2 | Admin or assigned coder with valid internal MFA/session | All practice users, sales, unassigned coder, group/partner, real org |
| Evidence update | Own Test practice owner/member; authorized Test admin/coder | Cross-org, sales, anon, invalid session/MFA, service-role direct spoofing |
| Explicit appeal review | Active internal Test admin/assigned coder | Practice roles, sales, unassigned coder, deactivated staff, spoofed reviewer/time |
| Letter-only list/edit | Own Test practice owner/member; editor remains draft-only | Cross-org, sales/group/partner, sent/non-draft edits, direct appeals table reads by practice |
| Protected letter source/download | Own Test practice or authorized staff after fresh step-up | Missing/expired step-up, cross-org, mixed-org ZIP, anon, service-only client bypass |
| Adjustment page | Own Test practice, authorized admin/assigned coder with PHI access | Real org even if generic rollout=100/allow-list includes it, cross-org, sales/anon |
| Payer deadline setter | Admin with fresh step-up, Test-gated payer | Practice/coder/sales/anon, cross-tenant unsupported payer, real org, missing step-up, invalid days |
| Per-CAS reversal mark | Same existing `can_manage_actions` tenant scope, Test gate | Direct authenticated INSERT/UPDATE/DELETE, invalid/stale fingerprint, empty action |
| Roster signing | Service-only RPC reached through authenticated practice-owner handler | Browser execution, practice member, staff/admin signing as owner, real org on v2 path, wrong actor/email/hash/consent |

Assert helper and trigger-function EXECUTE ACLs, RLS enabled/forced on the new table, null/missing/disabled master gates, and legacy adjustment endpoint bypass refusal. Assert new columns cannot be mutated via ordinary direct authenticated table updates. Snapshot existing policy definitions and engine hashes before/after; they must match. Verify a no-op edit does not invent a review and certification loss/deactivation removes the special label. Verify old remit-level review is retained, not silently transferred to all CAS rows.

### Concrete behavior regressions
- Known expired dates/true-false-null proof/waiver combinations; unknown dates produce Needs review, not presumed Appeal/Adjustment. GA traditional Medicare vs Medicare Advantage/Medicaid/commercial. Every returned denial row has exactly one action; expired/unstarted cases present. Existing monetary cohort/estimates match before and after.
- Reviewer with both certifications but no explicit review: ordinary label; explicit review + both: certified label; one/no certification: ordinary label; wording/category/attachment edits invalidate review. Tier 2 qa_reviews unchanged.
- Existing five appeal templates; own-practice read/edit round-trip; sent draft refusal; synthetic dispute box on page 1 with all required fields; 1-page and 2-page complete PDFs succeed; 3-page PDF blocked without truncation; oversized single/ZIP download blocked. Capture outbound AI inputs and assert absence of synthetic patient identifiers; preserve number, identity, payer and logging regressions.
- Multi-CAS remittance: CO-45 20 + CO-97 30 → two rows with 20/30, never two 50s; same CARC twice remains two stable events; absent code/date/reason/poster shows Unknown. Source uploader never appears as poster. Benchmark metadata is not a write-off. Negative/reversal amounts remain signed. Duplicate/source-refresh fingerprints prevent a stale mark attaching to another line.
- 2,501 adjustments across multiple pages: all retrieved exactly once with matching server count/amount; month/payer/provider/CARC/flagged filters and totals apply before paging. Posting date inside/outside verified payer window; unknown deadline explicitly unknown, not 90/365. No-date rows visibly separate. PR/OA-23 excluded from rows/totals; CO-253 and in-schedule CO-45 unflagged. Test both legacy and paged readers. Deadline screen creates absent payer-specific keys only after an admin save with fresh step-up; rejects unauthorized roles/invalid days; explicit Unknown clears the selected key and logs the action. No automatic/default deadline values.
- Roster: provider plus all entered staff names, Unicode/hyphen/apostrophe names; invalid/missing/numeric/control names, oversized arrays/payload, duplicate submission, incorrect owner/hash/consent. Forced failure rolls back agreement/details/roster/audit together. Historical roster remains NULL; saved BAA text/PDF hashes unchanged; existing PDF download still returns exact retained bytes.
- Claims scrubber remains `/app/claims`; Test old recovery URL redirects once to `/app/claims-recovery`, bookmarks/query strings retain their destination, no loops; same plan/session/role refusal on both recovery aliases. Real-classified synthetic org retains old behavior until approval.
- Monthly/yearly patient volumes read back independently on profile/onboarding/signing surroundings; canonical BAA text and agreement data do not contain the volume fields.

Reuse existing `tests/appeals-staff-access.test.ts`, `appeals-letters.test.ts`, `appeals-correspondence.test.ts`, `appeals-authorization.test.ts`, `appeals-deadline-totals.test.ts`, `baa-signature.test.ts`, `baa-canonical.test.ts`, `baa-pdf-fidelity.test.ts`, `baa-download.test.ts`, `plans.test.ts`, `plan-rules.test.ts`, upload regressions and shared golden tests. Add focused tests next to these, one concrete rule per test; no copy/style/snapshot assertions.

### Browser, integration and release gate
After build, verify the central flows through **genuine** authorized Test sessions: staff evidence save/review; practice letter read/edit/download; adjustment filter/page/reversal readback; new Test-owner BAA signing with roster/volume. Test 390/1024/1440 in light/dark/system with keyboard and WCAG AA checks. Synthetic route interception validates presentation only and is not signed-in persistence acceptance; minted Preview sessions have a known guard limitation, so Fiza may need to perform hosted flows herself. Never bypass the session guard.

Run focused tests and the full offline suite with bounded workers, plus isolated SQL matrix and the unchanged Summit golden **130 lines / $861.02**. No AI invocation, live DB test setup, emails, publication or real-organization activation is part of this review. Report actual pass/fail/skip counts after build; require separate Publish approval.

## Review validation actually performed
- Complete PostgreSQL syntax parsed locally: **97 statements, 18 PL/pgSQL function bodies**, plus the owner and compatibility DO bodies. The complete migration was not executed.
- Read-only schema/API checks confirmed `pg_input_is_valid(text,text)` and fee-schedule columns needed by the proposed read functions.
- Four function-source hashes match live `pg_get_functiondef` hashes. The proposal preserves original BAA acceptance validation and old workbench monetary expressions; both adjustment read paths now share the requested per-CAS exclusions.
- Source inspection confirms one new table/policy and **zero** replacements of existing policies, audit engines, claim financial rows or retained BAA agreements.
- **Isolated SQL proof passed:** actual FORCE-RLS reversal INSERT/UPSERT readback under a non-superuser BYPASSRLS function owner, direct authenticated UPDATE refusal, default-grant clearing, PR/OA-23 exclusion/total52, legitimate-adjustment flag exemptions, single-target lookup, internal admin gate and three rollback-only compatibility probes. Sessions/roles and unrelated legacy triggers were stubbed in this disposable fixture; this is not hosted authorization or full integration acceptance. The complete migration, application code, full offline suite and hosted flows were not run.

## Remaining risks / approval needs
- Payer-specific verified deadline settings are not presently configured; existing engine settings contain only type-level filing defaults. The proposed admin Payer deadlines screen will permit explicit entry after approval; warnings show Deadline unknown until authoritative payer-specific dates/settings are supplied. This proposal inserts no invented deadline values and changes no engine setting.
- Historical remits lack posting-author/date/reason evidence in many cases; new columns cannot reconstruct absent source data. Reprocessing any historical files needs separate approval and must not change financial rows to make warnings pass.
- Old signed BAAs are immutable; this proposal cannot attach rosters to old acceptances or force re-signing. New Test signings require the reviewed server code in the same deployment because the insert guard rejects a missing roster.
- Complete-migration catalog/type acceptance, hosted pre-COMMIT probes, full role matrix, genuine session/PDF round-trips and golden equivalence remain unexecuted. Fresh backup and explicit SQL/code go are required before implementation. No additional secret is proposed.

## Full 0186 v2 SQL — one block, do not apply

```sql
-- 0186 v2 — REVIEW ONLY. DO NOT APPLY, BUILD, OR RUN THE COMMENTED UNDO.
-- Prepared 2026-12-01 from read-only live schema/function definitions.
-- No engine, report, recovery-total, existing RLS, or retained BAA changes.
-- Proposed activation: Test organizations only. No clinical/claim backfill.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM public.engine_settings
      WHERE key='uploads.accept_real' AND value='true'::jsonb) THEN
    RAISE EXCEPTION '0186_REAL_UPLOADS_MUST_BE_OFF';
  END IF;
  IF to_regprocedure('public.appeal_workbench(uuid)') IS NULL
     OR to_regprocedure('public.baa_accept_v20261130(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)') IS NULL
     OR to_regclass('public.adjustment_reviews') IS NULL THEN
    RAISE EXCEPTION '0186_BASELINE_MISSING';
  END IF;
END $guard$;

DO $baseline$
BEGIN
 IF (SELECT md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid='public.appeal_workbench(uuid)'::regprocedure) IS DISTINCT FROM '4497ae1e69bbf744a254e6f910a63d09' THEN RAISE EXCEPTION '0186_BASELINE_CHANGED_appeal_workbench'; END IF;
 IF (SELECT md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid='public.adjustment_log_list(uuid)'::regprocedure) IS DISTINCT FROM 'cc03187c4da66aace98bff0a490ee58e' THEN RAISE EXCEPTION '0186_BASELINE_CHANGED_adjustment_log_list'; END IF;
 IF (SELECT md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid='public.adjustment_mark_reversal(uuid,boolean,text)'::regprocedure) IS DISTINCT FROM 'cf66c0164cb3b70bee28a4601d04471e' THEN RAISE EXCEPTION '0186_BASELINE_CHANGED_adjustment_mark_reversal'; END IF;
 IF (SELECT md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid='public.baa_accept_v20261130(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)'::regprocedure) IS DISTINCT FROM '34c532e1e129cac2168ce61d21c19352' THEN RAISE EXCEPTION '0186_BASELINE_CHANGED_baa_accept_v20261130'; END IF;
END $baseline$;

-- Null is UNKNOWN; do not infer positive/negative evidence from a missing value.
ALTER TABLE public.denials
  ADD COLUMN verified_filing_deadline date,
  ADD COLUMN verified_appeal_deadline date,
  ADD COLUMN submission_proof_verified boolean,
  ADD COLUMN signed_waiver_verified boolean,
  ADD COLUMN evidence_updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN evidence_updated_at timestamptz;
CREATE INDEX denials_evidence_updated_by_idx ON public.denials(evidence_updated_by);
ALTER TABLE public.appeals
  ADD COLUMN reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_at timestamptz;
CREATE INDEX appeals_reviewed_by_idx ON public.appeals(reviewed_by);
-- Source evidence, never upload time/uploader. CAS-level values may override these.
ALTER TABLE public.remits
  ADD COLUMN posting_date date,
  ADD COLUMN posted_by_name text,
  ADD COLUMN posting_reason text;
CREATE INDEX remits_org_posting_date_id_idx ON public.remits(org_id,posting_date DESC,id);
ALTER TABLE public.baa_acceptance_details ADD COLUMN signing_roster jsonb;
COMMENT ON COLUMN public.baa_acceptance_details.signing_roster IS
  'Immutable provider/staff first and last names at new acceptance; NULL for historical signatures. Never changes retained PDF bytes.';

-- Master only; private helper explicitly enforces Test, regardless of rollout/allow-list.
INSERT INTO public.feature_flags(flag,enabled,rollout_percent,organization_allow_list,updated_at)
VALUES ('changes_0186',true,0,ARRAY(SELECT id FROM public.organizations WHERE is_test=true),clock_timestamp())
ON CONFLICT(flag) DO UPDATE SET enabled=true,rollout_percent=0,
  organization_allow_list=EXCLUDED.organization_allow_list,updated_at=clock_timestamp();
INSERT INTO public.feature_flags(flag,enabled,rollout_percent,organization_allow_list,updated_at)
VALUES ('adjustments_log',true,0,ARRAY(SELECT id FROM public.organizations WHERE is_test=true),clock_timestamp())
ON CONFLICT(flag) DO UPDATE SET enabled=true,rollout_percent=0,
  organization_allow_list=EXCLUDED.organization_allow_list,updated_at=clock_timestamp();
CREATE FUNCTION public._changes_0186_enabled(p_org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT coalesce(p_org IS NOT NULL AND EXISTS(
   SELECT 1 FROM public.organizations o JOIN public.feature_flags f ON f.flag='changes_0186'
   WHERE o.id=p_org AND o.is_test=true AND f.enabled=true),false)
$fn$;
REVOKE ALL ON FUNCTION public._changes_0186_enabled(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._changes_0186_enabled(uuid) TO service_role;
CREATE FUNCTION public.changes_0186_enabled(p_org uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF p_org IS NULL OR NOT public.security_session_valid() OR NOT (
   public.is_member(p_org) OR public.is_admin()
   OR (public.is_internal_reviewer() AND public.can_manage_actions(p_org)))
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 RETURN public._changes_0186_enabled(p_org);
END $fn$;
CREATE FUNCTION public._adjustments_log_enabled(p_org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT public._changes_0186_enabled(p_org) AND EXISTS(
   SELECT 1 FROM public.feature_flags WHERE flag='adjustments_log' AND enabled=true)
$fn$;
REVOKE ALL ON FUNCTION public._adjustments_log_enabled(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._adjustments_log_enabled(uuid) TO service_role;
CREATE FUNCTION public.adjustments_log_enabled(p_org uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF p_org IS NULL OR NOT public.security_session_valid() OR NOT public.can_see_phi(p_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 RETURN public._adjustments_log_enabled(p_org);
END $fn$;

-- New evidence updates only; legacy ingestion may still update its old columns.
CREATE FUNCTION public.denial_evidence_guard_0186() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF (NEW.verified_filing_deadline,NEW.verified_appeal_deadline,
     NEW.submission_proof_verified,NEW.signed_waiver_verified)
   IS DISTINCT FROM (OLD.verified_filing_deadline,OLD.verified_appeal_deadline,
     OLD.submission_proof_verified,OLD.signed_waiver_verified) THEN
   IF NOT public._changes_0186_enabled(OLD.org_id)
      OR NOT public.security_session_valid() OR NOT public.can_manage_actions(OLD.org_id)
   THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
   NEW.evidence_updated_by:=auth.uid(); NEW.evidence_updated_at:=clock_timestamp();
   INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
   VALUES(auth.uid(),OLD.org_id,'denial_evidence_updated','denials',OLD.id);
 ELSE
   -- Attribution is server-owned; FK actor deletion may null it without impersonation.
   NEW.evidence_updated_at:=OLD.evidence_updated_at;
   IF NEW.evidence_updated_by IS DISTINCT FROM OLD.evidence_updated_by
      AND NEW.evidence_updated_by IS NOT NULL THEN
     RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
   END IF;
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER denial_evidence_guard_0186 BEFORE UPDATE ON public.denials
 FOR EACH ROW EXECUTE FUNCTION public.denial_evidence_guard_0186();
CREATE FUNCTION public.denial_set_evidence_0186(p_denial uuid,p_filing_deadline date,
 p_appeal_deadline date,p_submission_proof boolean,p_signed_waiver boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_org uuid;
BEGIN
 SELECT org_id INTO v_org FROM public.denials WHERE id=p_denial FOR UPDATE;
 IF v_org IS NULL OR NOT public._changes_0186_enabled(v_org)
    OR NOT public.security_session_valid() OR NOT public.can_manage_actions(v_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 UPDATE public.denials SET verified_filing_deadline=p_filing_deadline,
   verified_appeal_deadline=p_appeal_deadline,submission_proof_verified=p_submission_proof,
   signed_waiver_verified=p_signed_waiver WHERE id=p_denial;
END $fn$;

-- Review must be explicit and performed by active internal admin/coder.
-- Edits to wording/category/attachments invalidate the prior review.
CREATE FUNCTION public.appeal_review_guard_0186() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF (NEW.letter_text,NEW.letter_category,NEW.attachments)
       IS DISTINCT FROM (OLD.letter_text,OLD.letter_category,OLD.attachments) THEN
   NEW.reviewed_by:=NULL; NEW.reviewed_at:=NULL;
   IF OLD.reviewed_at IS NOT NULL THEN
     INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
     VALUES(auth.uid(),OLD.org_id,'appeal_review_invalidated','appeals',OLD.id);
   END IF;
 ELSIF (NEW.reviewed_by,NEW.reviewed_at) IS DISTINCT FROM (OLD.reviewed_by,OLD.reviewed_at) THEN
   -- FK deletion can unlink a removed reviewer without claiming a new review.
   IF NEW.reviewed_by IS NULL AND NEW.reviewed_at IS NOT DISTINCT FROM OLD.reviewed_at THEN RETURN NEW; END IF;
   IF NOT public._changes_0186_enabled(OLD.org_id) OR NOT public.security_session_valid()
      OR NOT public.is_internal_reviewer() OR NOT public.can_manage_actions(OLD.org_id)
      OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid()
        AND org_id='00000000-0000-0000-0000-000000000001'
        AND role IN ('admin','coder') AND deactivated_at IS NULL)
      OR NEW.reviewed_by IS DISTINCT FROM auth.uid() OR NEW.letter_text IS NULL
   THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
   NEW.reviewed_at:=clock_timestamp();
   INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
   VALUES(auth.uid(),OLD.org_id,'appeal_explicitly_reviewed','appeals',OLD.id);
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER appeal_review_guard_0186 BEFORE UPDATE ON public.appeals
 FOR EACH ROW EXECUTE FUNCTION public.appeal_review_guard_0186();
CREATE FUNCTION public.appeal_review_0186(p_appeal uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_org uuid;
BEGIN
 SELECT org_id INTO v_org FROM public.appeals WHERE id=p_appeal FOR UPDATE;
 IF v_org IS NULL OR NOT public._changes_0186_enabled(v_org) OR NOT public.security_session_valid()
    OR NOT public.is_internal_reviewer() OR NOT public.can_manage_actions(v_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 UPDATE public.appeals SET reviewed_by=auth.uid(),reviewed_at=clock_timestamp() WHERE id=p_appeal;
END $fn$;

-- Narrow practice letter list. No staff-workbench expansion and no direct appeals RLS change.
CREATE FUNCTION public.appeal_letters_0186(p_org uuid,p_offset integer DEFAULT 0,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v jsonb;
BEGIN
 IF NOT public._changes_0186_enabled(p_org) OR NOT public.security_session_valid()
    OR NOT public.is_practice_user(p_org) OR NOT public.can_see_phi(p_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
 THEN RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.appeals WHERE org_id=p_org),
   'rows',coalesce(jsonb_agg(t),'[]'::jsonb)) INTO v FROM (
   SELECT a.id appeal_id,a.status,a.letter_category,a.letter_text IS NOT NULL has_letter,
     CASE WHEN c.claim_number IS NULL THEN NULL ELSE '••'||right(c.claim_number,4) END claim_ref,
     coalesce(py.name,'Unknown payer') payer,c.dos,a.updated_at,
     coalesce(a.reviewed_at IS NOT NULL AND rp.role IN ('coder','admin')
       AND rp.org_id='00000000-0000-0000-0000-000000000001' AND rp.deactivated_at IS NULL
       AND rp.certified_rcm_specialist AND rp.cpc_certified_coder,false) reviewed_by_certified
   FROM public.appeals a JOIN public.denials d ON d.id=a.denial_id AND d.org_id=a.org_id
   JOIN public.claim_lines cl ON cl.id=d.claim_line_id AND cl.org_id=a.org_id
   JOIN public.claims c ON c.id=cl.claim_id AND c.org_id=a.org_id
   LEFT JOIN public.payers py ON py.id=d.payer_id LEFT JOIN public.profiles rp ON rp.id=a.reviewed_by
   WHERE a.org_id=p_org ORDER BY a.updated_at DESC,a.id LIMIT p_limit OFFSET p_offset
 ) t;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity)
 VALUES(auth.uid(),p_org,'appeal_letters_viewed','appeals');
 RETURN v;
END $fn$;
-- Protected letter source for own-practice or authorized internal reviewer; fresh step-up.
-- Ciphertext is decrypted only in the existing server download path, never sent to AI.
CREATE FUNCTION public.appeal_letter_source_0186(p_appeal uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE a public.appeals; v jsonb;
BEGIN
 SELECT * INTO a FROM public.appeals WHERE id=p_appeal;
 IF a.id IS NULL OR NOT public._changes_0186_enabled(a.org_id) OR NOT public.security_session_valid()
    OR NOT public.can_see_phi(a.org_id) OR NOT(
      public.is_practice_user(a.org_id) OR (public.is_internal_reviewer() AND public.can_manage_actions(a.org_id)))
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 PERFORM public.security_require_step_up();
 SELECT jsonb_build_object('appeal_id',a.id,'org_id',a.org_id,'status',a.status,
   'letter_category',a.letter_category,'letter_text',a.letter_text,'practice',o.name,
   'group_npi',o.group_npi,'provider',pr.full_name,'provider_npi',pr.npi,'payer',coalesce(py.name,'Unknown payer'),
   'claim_number',c.claim_number,'dos',c.dos,'submitted',c.claim_created,'cpt',cl.cpt,
   'modifiers',array_to_string(cl.modifiers,','),'icd10',array_to_string(cl.icd10,', '),'units',cl.units,
   'charge',cl.charge,'denied_amount',coalesce(d.denied_amount,cl.charge),'carc',d.carc,
   'rarc',array_to_string(d.rarc,', '),'denial_date',d.denial_date,'appeal_deadline',d.appeal_deadline,
   'patient_name_enc',CASE WHEN c.patient_name_enc IS NULL THEN NULL ELSE '\x'||encode(c.patient_name_enc,'hex') END,
   'patient_account_enc',CASE WHEN c.patient_account_enc IS NULL THEN NULL ELSE '\x'||encode(c.patient_account_enc,'hex') END,
   'phi_key_id',c.phi_key_id) INTO v
 FROM public.denials d JOIN public.claim_lines cl ON cl.id=d.claim_line_id AND cl.org_id=a.org_id
 JOIN public.claims c ON c.id=cl.claim_id AND c.org_id=a.org_id
 JOIN public.organizations o ON o.id=a.org_id LEFT JOIN public.providers pr ON pr.id=c.provider_id
 LEFT JOIN public.payers py ON py.id=d.payer_id WHERE d.id=a.denial_id AND d.org_id=a.org_id;
 IF v IS NULL THEN RAISE EXCEPTION 'Not available' USING ERRCODE='P0001'; END IF;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),a.org_id,'appeal_letter_source_viewed','appeals',a.id);
 RETURN v;
END $fn$;

-- Per-CAS review is a separate entity from the existing remit-level review.
CREATE TABLE public.adjustment_line_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 remit_id uuid NOT NULL REFERENCES public.remits(id) ON DELETE CASCADE,
 adjustment_index integer NOT NULL CHECK(adjustment_index>=0),
 source_fingerprint text NOT NULL CHECK(source_fingerprint ~ '^[a-f0-9]{32}$'),
 marked_for_reversal boolean NOT NULL DEFAULT false,
 corrective_action text,
 updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(remit_id,adjustment_index,source_fingerprint)
);
REVOKE ALL ON public.adjustment_line_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.adjustment_line_reviews TO authenticated;
GRANT ALL ON public.adjustment_line_reviews TO service_role;
ALTER TABLE public.adjustment_line_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adjustment_line_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY adjustment_line_reviews_read ON public.adjustment_line_reviews FOR SELECT TO authenticated
 USING((SELECT public.security_session_valid()) AND public.can_see_phi(org_id));
CREATE INDEX adjustment_line_reviews_org_idx ON public.adjustment_line_reviews(org_id);
CREATE INDEX adjustment_line_reviews_actor_idx ON public.adjustment_line_reviews(updated_by);
-- remit_id is indexed by the unique constraint. No direct authenticated writes.

-- Payer-specific settings are read only if explicitly configured with a valid value.
-- Existing type defaults (90/365) are NOT treated as verified payer-specific deadlines.
CREATE FUNCTION public._payer_deadline_0186(p_payer uuid,p_kind text,p_anchor date) RETURNS date
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v text; k text;
BEGIN
 IF p_payer IS NULL OR p_anchor IS NULL OR p_kind NOT IN ('filing','appeal') THEN RETURN NULL; END IF;
 k:=CASE p_kind WHEN 'filing' THEN 'hygiene.filing_limit_days.payer.' ELSE 'appeals.deadline_days.payer.' END||p_payer::text;
 SELECT value#>>'{}' INTO v FROM public.engine_settings WHERE key=k;
 IF v IS NULL OR v !~ '^[0-9]{1,4}$' OR v::integer NOT BETWEEN 1 AND 3660 THEN RETURN NULL; END IF;
 RETURN p_anchor+v::integer;
END $fn$;
REVOKE ALL ON FUNCTION public._payer_deadline_0186(uuid,text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._payer_deadline_0186(uuid,text,date) TO service_role;

-- Proposed admin Payer deadlines tab writes only explicit user-entered values.
-- Existing admin_set_setting only updates existing arbitrary keys; it cannot create these missing keys.
CREATE FUNCTION public.admin_set_payer_deadlines_0186(p_payer uuid,p_filing_days integer,p_appeal_days integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_org uuid; k text; v integer;
BEGIN
 PERFORM public.security_require_step_up();
 PERFORM public.require_admin();
 SELECT org_id INTO v_org FROM public.payers WHERE id=p_payer FOR UPDATE;
 IF v_org IS NULL OR NOT public._changes_0186_enabled(v_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF (p_filing_days IS NOT NULL AND p_filing_days NOT BETWEEN 1 AND 3660)
    OR (p_appeal_days IS NOT NULL AND p_appeal_days NOT BETWEEN 1 AND 3660)
 THEN RAISE EXCEPTION 'Deadline days must be 1–3660 or Unknown' USING ERRCODE='22023'; END IF;
 FOR k,v IN SELECT 'hygiene.filing_limit_days.payer.'||p_payer::text,p_filing_days
          UNION ALL SELECT 'appeals.deadline_days.payer.'||p_payer::text,p_appeal_days LOOP
   IF v IS NULL THEN
     DELETE FROM public.engine_settings WHERE key=k;
   ELSE
     INSERT INTO public.engine_settings(key,value,updated_by,updated_at)
     VALUES(k,to_jsonb(v),auth.uid(),clock_timestamp())
     ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at;
   END IF;
 END LOOP;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),v_org,'payer_deadlines_updated','payers',p_payer);
END $fn$;
REVOKE ALL ON FUNCTION public.admin_set_payer_deadlines_0186(uuid,integer,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_payer_deadlines_0186(uuid,integer,integer) TO authenticated;

-- Normalize existing CAS evidence for reading; no remit/denial/claim rewrites.
-- index 0 is an explicitly UNKNOWN-code aggregate only when no CAS amount pairs exist.
CREATE FUNCTION public._adjustment_rows_0186(p_org uuid,p_remit uuid DEFAULT NULL,p_index integer DEFAULT NULL) RETURNS TABLE(
 remit_id uuid,adjustment_index integer,source_fingerprint text,claim_ref text,patient_ref text,
 dos date,check_date date,posting_date date,period_date date,period_basis text,
 payer text,payer_id uuid,payer_type text,provider text,provider_id uuid,cpt text,
 billed numeric,allowed numeric,paid numeric,contracted_allowed numeric,
 group_code text,carc text,adjustment_amount numeric,reason text,posted_by text,
 filing_deadline date,appeal_deadline date,deadline_status text,
 inside_window boolean,co45_over_schedule boolean,missing_reason_code boolean,
 marked_for_reversal boolean,corrective_action text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 WITH raw AS (
 SELECT r.*,cl.cpt,cl.modifiers,cl.units,c.claim_number,c.patient_hash,c.dos,c.provider_id,
   coalesce(r.payer_id,c.payer_id) actual_payer,
   a.idx,a.item,
   CASE WHEN a.item->>'amount' ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (a.item->>'amount')::numeric END cas_amount
 FROM public.remits r JOIN public.claim_lines cl ON cl.id=r.claim_line_id AND cl.org_id=r.org_id
 JOIN public.claims c ON c.id=cl.claim_id AND c.org_id=r.org_id
 LEFT JOIN LATERAL (
   SELECT x.item,x.idx::integer FROM jsonb_array_elements(
     CASE WHEN jsonb_typeof(r.adjustments)='array' THEN r.adjustments ELSE '[]'::jsonb END
   ) WITH ORDINALITY x(item,idx)
   WHERE x.item->>'amount' ~ '^-?[0-9]+(\.[0-9]+)?$'
     AND coalesce(x.item->>'kind','')<>'fee_schedule_allowed'
 ) a ON true WHERE r.org_id=p_org AND (p_remit IS NULL OR r.id=p_remit)
 ), shaped AS (
 SELECT r.*,
   coalesce(idx,0) ai,
   md5(coalesce(item::text,jsonb_build_object('amount',adjustment_amount)::text)) fp,
   CASE WHEN idx IS NULL THEN adjustment_amount ELSE cas_amount END amt,
   CASE WHEN idx IS NULL THEN NULL ELSE nullif(upper(btrim(item->>'group')),'') END grp,
   CASE WHEN idx IS NULL THEN NULL ELSE nullif(upper(btrim(item->>'carc')),'') END code,
   -- Validated CAS-level date override; invalid source values stay Unknown.
   coalesce(CASE WHEN item->>'posting_date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     AND pg_input_is_valid(item->>'posting_date','date') THEN (item->>'posting_date')::date END, r.posting_date) posted,
   coalesce(nullif(btrim(item->>'posted_by'),''),nullif(btrim(posted_by_name),''),'Unknown') poster,
   coalesce(nullif(btrim(item->>'reason'),''),nullif(btrim(posting_reason),''),'Unknown') why
 FROM raw r
 ), final AS (
 SELECT s.*,coalesce(py.name,'Unknown payer') pn,py.payer_type pt,coalesce(pr.full_name,'Unknown') provider_name,
   fs.rate*coalesce(s.units,1) schedule_allowed,
   coalesce(d.verified_filing_deadline,public._payer_deadline_0186(s.actual_payer,'filing',s.dos)) fd,
   coalesce(d.verified_appeal_deadline,public._payer_deadline_0186(s.actual_payer,'appeal',d.denial_date)) ad,
   coalesce(lr.marked_for_reversal,false) marked,lr.corrective_action ca
 FROM shaped s LEFT JOIN public.payers py ON py.id=s.actual_payer
 LEFT JOIN public.providers pr ON pr.id=s.provider_id
 LEFT JOIN LATERAL (SELECT f.rate FROM public.fee_schedules f
   WHERE f.org_id=p_org AND f.payer_id=s.actual_payer AND f.cpt=s.cpt
     AND (f.modifier IS NULL OR f.modifier=ANY(s.modifiers))
     AND (f.effective_from IS NULL OR f.effective_from<=s.dos)
     AND (f.effective_to IS NULL OR f.effective_to>=s.dos)
   ORDER BY (f.modifier IS NOT NULL) DESC,f.effective_from DESC NULLS LAST,f.id LIMIT 1) fs ON true
 LEFT JOIN LATERAL (SELECT dd.verified_filing_deadline,dd.verified_appeal_deadline,dd.denial_date
   FROM public.denials dd WHERE dd.org_id=p_org AND dd.claim_line_id=s.claim_line_id
   ORDER BY dd.denial_date DESC NULLS LAST,dd.id LIMIT 1) d ON true
 LEFT JOIN public.adjustment_line_reviews lr ON lr.remit_id=s.id AND lr.adjustment_index=s.ai
   AND lr.source_fingerprint=s.fp AND lr.org_id=p_org
 WHERE s.amt IS NOT NULL AND s.amt<>0
   AND (p_index IS NULL OR s.ai=p_index)
   AND s.grp IS DISTINCT FROM 'PR'
   AND NOT (coalesce(s.grp,'')='OA' AND coalesce(s.code,'')='23')
 ) SELECT f.id,f.ai,f.fp,
   CASE WHEN f.claim_number IS NULL THEN NULL ELSE '••'||right(f.claim_number,4) END,
   CASE WHEN f.patient_hash IS NULL THEN NULL ELSE '••'||right(f.patient_hash,6) END,
   f.dos,f.check_date,f.posted,coalesce(f.posted,f.check_date,f.dos),
   CASE WHEN f.posted IS NOT NULL THEN 'posting_date' WHEN f.check_date IS NOT NULL THEN 'check_date' ELSE 'dos' END,
   f.pn,f.actual_payer,f.pt,f.provider_name,f.provider_id,f.cpt,
   f.billed,f.allowed,f.paid,f.schedule_allowed,f.grp,f.code,f.amt,f.why,f.poster,f.fd,f.ad,
   CASE WHEN f.fd IS NULL AND f.ad IS NULL THEN 'Deadline unknown'
        WHEN f.fd IS NULL OR f.ad IS NULL THEN 'One deadline unknown' ELSE 'Known' END,
   coalesce(f.posted IS NOT NULL AND f.grp IS DISTINCT FROM 'PR' AND f.amt>0
     AND NOT (coalesce(f.grp,'')='CO' AND coalesce(f.code,'')='253')
     AND NOT (coalesce(f.grp,'')='OA' AND coalesce(f.code,'')='23')
     AND (f.posted<=f.fd OR f.posted<=f.ad)
     AND (f.grp IS DISTINCT FROM 'CO' OR f.code IS DISTINCT FROM '45'
       OR f.amt>greatest(0,f.billed-f.schedule_allowed)+0.01),false),
   coalesce(f.grp='CO' AND f.code='45' AND f.billed IS NOT NULL AND f.schedule_allowed IS NOT NULL
     AND f.amt>greatest(0,f.billed-f.schedule_allowed)+0.01,false),
   f.code IS NULL,f.marked,f.ca FROM final f
$fn$;
REVOKE ALL ON FUNCTION public._adjustment_rows_0186(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._adjustment_rows_0186(uuid,uuid,integer) TO service_role;

CREATE FUNCTION public.adjustment_log_page_0186(p_org uuid,p_offset integer DEFAULT 0,p_limit integer DEFAULT 50,
 p_month date DEFAULT NULL,p_payer uuid DEFAULT NULL,p_provider uuid DEFAULT NULL,p_carc text DEFAULT NULL,
 p_flagged_only boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v jsonb;
BEGIN
 IF NOT public._adjustments_log_enabled(p_org) OR NOT public.security_session_valid() OR NOT public.can_see_phi(p_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_carc IS NOT NULL AND length(p_carc)>40)
 THEN RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023'; END IF;
 WITH rows AS MATERIALIZED (
 SELECT * FROM public._adjustment_rows_0186(p_org) r
 WHERE (r.period_date BETWEEN (current_date-interval '12 months')::date AND current_date OR r.period_date IS NULL)
   AND (p_month IS NULL OR date_trunc('month',r.period_date)=date_trunc('month',p_month))
   AND (p_payer IS NULL OR r.payer_id=p_payer) AND (p_provider IS NULL OR r.provider_id=p_provider)
   AND (p_carc IS NULL OR (p_carc='__missing__' AND r.carc IS NULL) OR r.carc=upper(btrim(p_carc)))
   AND (NOT coalesce(p_flagged_only,false) OR r.inside_window OR r.co45_over_schedule OR r.missing_reason_code)
 ), page AS (SELECT * FROM rows ORDER BY period_date DESC NULLS LAST,remit_id,adjustment_index LIMIT p_limit OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM rows),
   'amount',(SELECT coalesce(sum(adjustment_amount),0) FROM rows),
   'unknown_date_rows',(SELECT count(*) FROM rows WHERE period_date IS NULL),
   'rows',coalesce((SELECT jsonb_agg(page ORDER BY period_date DESC NULLS LAST,remit_id,adjustment_index) FROM page),'[]'::jsonb)) INTO v;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity)
 VALUES(auth.uid(),p_org,'adjustment_log_viewed','remits');
 RETURN v;
END $fn$;
CREATE FUNCTION public.adjustment_mark_reversal_0186(p_remit uuid,p_index integer,p_fingerprint text,
 p_marked boolean,p_corrective_action text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_org uuid;
BEGIN
 SELECT org_id INTO v_org FROM public.remits WHERE id=p_remit FOR UPDATE;
 IF v_org IS NULL OR NOT public._adjustments_log_enabled(v_org) OR NOT public.security_session_valid()
    OR NOT public.can_manage_actions(v_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF p_index IS NULL OR p_index<0 OR p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{32}$'
    OR p_marked IS NULL OR (p_marked AND coalesce(length(btrim(p_corrective_action)),0) NOT BETWEEN 1 AND 500)
    OR length(coalesce(p_corrective_action,''))>500
 THEN RAISE EXCEPTION 'Enter a corrective action of 1–500 characters' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public._adjustment_rows_0186(v_org,p_remit,p_index)
     WHERE remit_id=p_remit AND adjustment_index=p_index AND source_fingerprint=p_fingerprint)
 THEN RAISE EXCEPTION 'Adjustment changed; reload the list' USING ERRCODE='P0001'; END IF;
 INSERT INTO public.adjustment_line_reviews(org_id,remit_id,adjustment_index,source_fingerprint,
   marked_for_reversal,corrective_action,updated_by,updated_at)
 VALUES(v_org,p_remit,p_index,p_fingerprint,p_marked,nullif(btrim(p_corrective_action),''),auth.uid(),clock_timestamp())
 ON CONFLICT(remit_id,adjustment_index,source_fingerprint) DO UPDATE
 SET marked_for_reversal=EXCLUDED.marked_for_reversal,corrective_action=EXCLUDED.corrective_action,
     updated_by=auth.uid(),updated_at=clock_timestamp();
 INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),v_org,CASE WHEN p_marked THEN 'adjustment_line_marked_reversal' ELSE 'adjustment_line_unmarked_reversal' END,'remits',p_remit);
END $fn$;

-- Roster validation contains no changes to the canonical BAA prose or signature bytes.
CREATE FUNCTION public._baa_roster_valid_0186(p_roster jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $fn$
DECLARE person jsonb; n text;
BEGIN
 IF p_roster IS NULL OR jsonb_typeof(p_roster)<>'object' OR octet_length(p_roster::text)>65536
    OR jsonb_typeof(p_roster->'provider') IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_roster->'staff') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_roster) k WHERE k NOT IN ('provider','staff'))
    OR jsonb_array_length(p_roster->'staff')>200 THEN RETURN false; END IF;
 FOR person IN SELECT p_roster->'provider' UNION ALL SELECT value FROM jsonb_array_elements(p_roster->'staff') LOOP
   IF jsonb_typeof(person)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(person) k WHERE k NOT IN ('first_name','last_name')) THEN RETURN false; END IF;
   FOREACH n IN ARRAY ARRAY['first_name','last_name'] LOOP
     IF jsonb_typeof(person->n) IS DISTINCT FROM 'string' OR length(btrim(person->>n)) NOT BETWEEN 1 AND 100
        OR person->>n !~ '[[:alpha:]]' OR person->>n ~ '[[:digit:][:cntrl:]]'
     THEN RETURN false; END IF;
   END LOOP;
 END LOOP;
 RETURN true;
END $fn$;
REVOKE ALL ON FUNCTION public._baa_roster_valid_0186(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._baa_roster_valid_0186(jsonb) TO service_role;
CREATE FUNCTION public.baa_roster_guard_0186() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_org uuid;
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW.signing_roster IS DISTINCT FROM OLD.signing_roster THEN
     RAISE EXCEPTION 'Signed acceptance roster is immutable' USING ERRCODE='22023';
   END IF;
 ELSE
   SELECT org_id INTO v_org FROM public.baa_agreements WHERE id=NEW.agreement_id;
   IF public._changes_0186_enabled(v_org) AND NOT public._baa_roster_valid_0186(NEW.signing_roster)
   THEN RAISE EXCEPTION 'BAA_INVALID_ROSTER' USING ERRCODE='22023'; END IF;
   IF NEW.signing_roster IS NOT NULL AND NOT public._baa_roster_valid_0186(NEW.signing_roster)
   THEN RAISE EXCEPTION 'BAA_INVALID_ROSTER' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER baa_roster_guard_0186 BEFORE INSERT OR UPDATE OF signing_roster ON public.baa_acceptance_details
 FOR EACH ROW EXECUTE FUNCTION public.baa_roster_guard_0186();

-- Test-only workbench v2: ALL denied lines, including expired/not-started.
-- Existing estimate expressions preserved. legacy flag prevents new table rows changing summary totals.
CREATE OR REPLACE FUNCTION public.appeal_workbench_0186(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric, modifiers text, reviewed_by_certified boolean, verified_filing_deadline date, verified_appeal_deadline date, submission_proof_verified boolean, signed_waiver_verified boolean, payer_type text, included_in_legacy_totals boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not public._changes_0186_enabled(p_org) or not public.security_session_valid() or not (public.is_internal_reviewer() AND public.can_manage_actions(p_org)) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
   allowed_by_code as materialized (
     select c.payer_id, cl.cpt, avg(cl.allowed / nullif(cl.units, 0)) as unit_allowed
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id, cl.cpt
   ),
   allowed_by_payer as materialized (
     select c.payer_id, sum(cl.allowed) / nullif(sum(cl.charge), 0) as charge_ratio
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id
   ),
  base as (
    select d.id, a.id aid, a.status ast,
      case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end lc,
      coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      round(coalesce(ac.unit_allowed * cl.units, ar.charge_ratio * cl.charge, 0), 2) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at,
      nullif(array_to_string(cl.modifiers, ','), '') mods,
      coalesce(a.reviewed_at IS NOT NULL AND rp.role IN ('coder','admin')
        AND rp.org_id='00000000-0000-0000-0000-000000000001' AND rp.deactivated_at IS NULL
        AND rp.certified_rcm_specialist AND rp.cpc_certified_coder,false) cert,
      d.verified_filing_deadline fdv,d.verified_appeal_deadline adv,
      d.submission_proof_verified proof,d.signed_waiver_verified waiver,py.payer_type pt,
      (a.id IS NOT NULL OR ((appeal_letter_category(d.category) IS NOT NULL OR d.category='eligibility')
        AND (d.appeal_deadline IS NULL OR d.appeal_deadline>=current_date))) legacy

    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
    left join profiles rp on rp.id = a.reviewed_by
     left join allowed_by_code ac on ac.payer_id = d.payer_id and ac.cpt = cl.cpt
     left join allowed_by_payer ar on ar.payer_id = d.payer_id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org)
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * v_over, 2) end, v_over,
    b.mods, b.cert, b.fdv, b.adv, b.proof, b.waiver, b.pt, b.legacy
  from base b order by b.dl nulls last, b.amt desc;
end $function$;

-- Legacy read endpoint: identical return shape; shared per-CAS exclusions/totals, no 2,000-row cap.
CREATE OR REPLACE FUNCTION public.adjustment_log_list(p_org uuid)
 RETURNS TABLE(remit_id uuid, claim_ref text, dos date, check_date date, payer text, payer_type text, provider text, cpt text, billed numeric, allowed numeric, paid numeric, contracted_allowed numeric, group_code text, carc text, adjustment_amount numeric, appeal_deadline date, marked_for_reversal boolean, reversal_note text, reversal_updated_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF p_org IS NULL OR NOT public.security_session_valid() OR NOT public.can_see_phi(p_org)
    OR NOT public._adjustments_log_enabled(p_org)
 THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT r.remit_id,r.claim_ref,r.dos,r.check_date,r.payer,r.payer_type,r.provider,r.cpt,
   r.billed,r.allowed,r.paid,r.contracted_allowed,r.group_code,r.carc,r.adjustment_amount,r.appeal_deadline,
   r.marked_for_reversal,r.corrective_action,lr.updated_at
 FROM public._adjustment_rows_0186(p_org) r
 LEFT JOIN public.adjustment_line_reviews lr ON lr.remit_id=r.remit_id
   AND lr.adjustment_index=r.adjustment_index AND lr.source_fingerprint=r.source_fingerprint
 WHERE r.period_date BETWEEN (current_date-interval '12 months')::date AND current_date OR r.period_date IS NULL
 ORDER BY r.period_date DESC NULLS LAST,r.remit_id,r.adjustment_index;
END $function$;

-- Legacy endpoint: original body, only gate changed to Test-only.
CREATE OR REPLACE FUNCTION public.adjustment_mark_reversal(p_remit uuid, p_marked boolean, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_org uuid;
BEGIN
  SELECT org_id INTO v_org FROM public.remits WHERE id = p_remit;
  IF v_org IS NULL
     OR NOT public.security_session_valid()
     OR NOT public.can_manage_actions(v_org)
     OR NOT public._adjustments_log_enabled(v_org)
  THEN
    RAISE EXCEPTION 'Forbidden' USING errcode = '42501';
  END IF;
  IF p_marked AND coalesce(length(trim(p_note)), 0) = 0 THEN
    RAISE EXCEPTION 'Enter a note explaining why to reverse this adjustment';
  END IF;
  IF p_note IS NOT NULL AND char_length(trim(p_note)) > 500 THEN
    RAISE EXCEPTION 'Note must be 500 characters or fewer';
  END IF;

  INSERT INTO public.adjustment_reviews (org_id, remit_id, marked_for_reversal, note, updated_by, updated_at)
  VALUES (v_org, p_remit, coalesce(p_marked, false), nullif(trim(coalesce(p_note, '')), ''), auth.uid(), now())
  ON CONFLICT (remit_id) DO UPDATE
  SET marked_for_reversal = EXCLUDED.marked_for_reversal,
      note                = EXCLUDED.note,
      updated_by          = EXCLUDED.updated_by,
      updated_at          = now();

  INSERT INTO public.audit_log (org_id, actor_id, action, entity, entity_id)
  VALUES (
    v_org,
    auth.uid(),
    CASE WHEN p_marked THEN 'adjustment_marked_reversal' ELSE 'adjustment_unmarked_reversal' END,
    'remits',
    p_remit
  );
END $function$;

-- Test-only new signing RPC; unchanged owner/service/hash/consent/time/audit checks.
CREATE OR REPLACE FUNCTION public.baa_accept_roster_0186(p_org uuid, p_actor uuid, p_entity text, p_address text, p_npi_tin text, p_signer text, p_title text, p_email text, p_hash text, p_ip inet, p_agree boolean, p_roster jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_npi_tin text; v_is_test boolean;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT public._changes_0186_enabled(p_org) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
  END IF;
  IF NOT public._baa_roster_valid_0186(p_roster) THEN
    RAISE EXCEPTION 'BAA_INVALID_ROSTER' USING ERRCODE='22023';
  END IF;
  v_npi_tin := regexp_replace(coalesce(p_npi_tin,''), '[[:space:]-]', '', 'g');
  IF p_agree IS DISTINCT FROM true OR p_ip IS NULL OR
     coalesce(length(btrim(p_entity)),0) NOT BETWEEN 1 AND 300 OR
     coalesce(length(btrim(p_address)),0) NOT BETWEEN 1 AND 1000 OR
     coalesce(length(btrim(p_signer)),0) NOT BETWEEN 1 AND 300 OR
     (SELECT count(*) FROM regexp_split_to_table(btrim(coalesce(p_signer,'')), '[[:space:]]+') AS part WHERE part ~ '[[:alpha:]]') < 2 OR
     coalesce(length(btrim(p_title)),0) NOT BETWEEN 1 AND 200 OR
     v_npi_tin !~ '^[0-9]{9,10}$' OR
     coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' OR
     coalesce(length(p_email),0) NOT BETWEEN 3 AND 320 THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles
      WHERE id = p_actor AND org_id = p_org AND role = 'practice_owner'
        AND deactivated_at IS NULL) OR
     NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_actor AND email = p_email)
  THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  SELECT coalesce(is_test, false) INTO v_is_test FROM public.organizations WHERE id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BAA_ORG_NOT_FOUND'; END IF;
  IF length(v_npi_tin) = 10 AND NOT public.npi_check_digit_ok(v_npi_tin) THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF length(v_npi_tin) = 9 AND public.is_test_tax_id(v_npi_tin) AND NOT v_is_test THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.baa_agreements
      WHERE org_id = p_org AND baa_version = '2026-11-30') THEN
    RAISE EXCEPTION 'BAA_ALREADY_ACCEPTED';
  END IF;
  INSERT INTO public.baa_agreements
    (org_id,baa_version,signer_id,signer_name,signer_title,signed_ip,signed_at)
  VALUES (p_org,'2026-11-30',p_actor,btrim(p_signer),btrim(p_title),p_ip,clock_timestamp())
  RETURNING id INTO v_id;
  INSERT INTO public.baa_acceptance_details
    (agreement_id,text_sha256,client_entity_name,client_address,client_npi_tin,
     client_signature,signer_email,authority_confirmed,signing_roster)
  VALUES (v_id,p_hash,btrim(p_entity),btrim(p_address),v_npi_tin,
          '/s/ ' || btrim(p_signer),p_email,true,p_roster);
  UPDATE public.organizations SET lead_status = 'baa_signed'
    WHERE id = p_org AND (lead_status IS NULL OR btrim(lead_status) IN ('', 'signed_up'));
  INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id,ip)
  VALUES(p_actor,p_org,'sign_baa','baa_agreements',v_id,p_ip);
  RETURN v_id;
END $function$;

REVOKE ALL ON FUNCTION public.changes_0186_enabled(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.changes_0186_enabled(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.adjustments_log_enabled(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.adjustments_log_enabled(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.denial_set_evidence_0186(uuid,date,date,boolean,boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.denial_set_evidence_0186(uuid,date,date,boolean,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.appeal_review_0186(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.appeal_review_0186(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.appeal_letters_0186(uuid,integer,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.appeal_letters_0186(uuid,integer,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.appeal_letter_source_0186(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.appeal_letter_source_0186(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.appeal_workbench_0186(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.appeal_workbench_0186(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.adjustment_log_page_0186(uuid,integer,integer,date,uuid,uuid,text,boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.adjustment_log_page_0186(uuid,integer,integer,date,uuid,uuid,text,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.adjustment_mark_reversal_0186(uuid,integer,text,boolean,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.adjustment_mark_reversal_0186(uuid,integer,text,boolean,text) TO authenticated;
REVOKE ALL ON FUNCTION public.denial_evidence_guard_0186() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.denial_evidence_guard_0186() TO service_role;
REVOKE ALL ON FUNCTION public.appeal_review_guard_0186() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.appeal_review_guard_0186() TO service_role;
REVOKE ALL ON FUNCTION public.baa_roster_guard_0186() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.baa_roster_guard_0186() TO service_role;
REVOKE ALL ON FUNCTION public.baa_accept_roster_0186(uuid,uuid,text,text,text,text,text,text,text,inet,boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.baa_accept_roster_0186(uuid,uuid,text,text,text,text,text,text,text,inet,boolean,jsonb) TO service_role;

-- FORCE RLS still applies to ordinary owners: fail before COMMIT if the
-- reversal SECURITY DEFINER owner lacks BYPASSRLS/superuser. Do not add broad write policies.
DO $owner$
DECLARE v_owner oid;
BEGIN
 SELECT proowner INTO v_owner FROM pg_proc
  WHERE oid='public.adjustment_mark_reversal_0186(uuid,integer,text,boolean,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE oid=v_owner AND (rolbypassrls OR rolsuper)
   AND has_table_privilege(v_owner,'public.adjustment_line_reviews','INSERT')
   AND has_table_privilege(v_owner,'public.adjustment_line_reviews','UPDATE')
   AND has_table_privilege(v_owner,'public.remits','SELECT')
   AND has_table_privilege(v_owner,'public.remits','UPDATE'))
 THEN RAISE EXCEPTION '0186_REVERSAL_OWNER_MUST_BYPASS_RLS'; END IF;
END $owner$;

-- ROLE-ISOLATION ACL ASSERTIONS: verify before committing the approved application.
-- Actual own/cross-org/session/MFA probes are listed in the accompanying test plan.
DO $acl$
DECLARE f text; r text;
BEGIN
 FOREACH f IN ARRAY ARRAY[
 'changes_0186_enabled(uuid)','adjustments_log_enabled(uuid)',
 'denial_set_evidence_0186(uuid,date,date,boolean,boolean)','appeal_review_0186(uuid)',
 'admin_set_payer_deadlines_0186(uuid,integer,integer)',
 'appeal_letters_0186(uuid,integer,integer)','appeal_letter_source_0186(uuid)',
 'appeal_workbench_0186(uuid)','adjustment_log_page_0186(uuid,integer,integer,date,uuid,uuid,text,boolean)',
 'adjustment_mark_reversal_0186(uuid,integer,text,boolean,text)'] LOOP
   IF has_function_privilege('anon','public.'||f,'EXECUTE')
      OR has_function_privilege('service_role','public.'||f,'EXECUTE')
      OR NOT has_function_privilege('authenticated','public.'||f,'EXECUTE')
   THEN RAISE EXCEPTION '0186_CLIENT_RPC_ACL: %',f; END IF;
 END LOOP;
 FOREACH f IN ARRAY ARRAY['_changes_0186_enabled(uuid)','_adjustments_log_enabled(uuid)',
   '_payer_deadline_0186(uuid,text,date)','_adjustment_rows_0186(uuid,uuid,integer)','_baa_roster_valid_0186(jsonb)',
   'denial_evidence_guard_0186()','appeal_review_guard_0186()','baa_roster_guard_0186()',
   'baa_accept_roster_0186(uuid,uuid,text,text,text,text,text,text,text,inet,boolean,jsonb)'] LOOP
   FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
     IF has_function_privilege(r,'public.'||f,'EXECUTE') THEN RAISE EXCEPTION '0186_PRIVATE_RPC_ACL: %',f; END IF;
   END LOOP;
   IF NOT has_function_privilege('service_role','public.'||f,'EXECUTE') THEN RAISE EXCEPTION '0186_SERVICE_RPC_ACL: %',f; END IF;
 END LOOP;
 IF has_table_privilege('anon','public.adjustment_line_reviews','SELECT,INSERT,UPDATE,DELETE')
    OR has_table_privilege('authenticated','public.adjustment_line_reviews','INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION '0186_REVIEW_TABLE_ACL'; END IF;
 IF public._changes_0186_enabled(NULL) OR public._adjustments_log_enabled(NULL)
 THEN RAISE EXCEPTION '0186_NULL_GATE'; END IF;
 IF EXISTS(SELECT 1 FROM public.organizations WHERE is_test IS DISTINCT FROM true
   AND (public._changes_0186_enabled(id) OR public._adjustments_log_enabled(id)))
 THEN RAISE EXCEPTION '0186_REAL_ORG_GATE'; END IF;
END $acl$;

-- Mandatory pre-COMMIT compatibility probes: synthetic rows classified is_test=false.
-- No customer rows, managed auth rows, signed evidence, or outbound sends are changed.
-- Borrow only an existing Az Family Health Test owner identity inside the rollback
-- subtransaction; profile affiliation, queued events and all fixtures are restored.
-- Absence of that synthetic owner, or ANY unexpected failure, aborts the migration.
DO $compatibility$
DECLARE
 v_actor uuid; v_source_org uuid; v_email text; v_profile jsonb;
 v_real_org uuid:=gen_random_uuid(); v_claim uuid:=gen_random_uuid();
 v_line uuid:=gen_random_uuid(); v_denial uuid:=gen_random_uuid(); v_appeal uuid:=gen_random_uuid();
 v_agreement uuid; v_before jsonb; v_after jsonb; v_rows integer; v_pass boolean:=false;
BEGIN
 SELECT p.id,p.org_id,u.email,to_jsonb(p) INTO v_actor,v_source_org,v_email,v_profile
 FROM public.profiles p JOIN public.organizations o ON o.id=p.org_id
 JOIN auth.users u ON u.id=p.id
 WHERE o.is_test=true AND o.name ILIKE 'Az Family Health%'
   AND o.name NOT ILIKE '%Summit%' AND p.role='practice_owner'
   AND p.deactivated_at IS NULL AND u.email IS NOT NULL
 ORDER BY p.created_at,p.id LIMIT 1;
 IF v_actor IS NULL THEN RAISE EXCEPTION '0186_SYNTHETIC_PROBE_OWNER_REQUIRED'; END IF;
 BEGIN
   -- Existing BAA path remains service-only. No security function is replaced.
   PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
   INSERT INTO public.organizations(id,name,is_test,is_internal,plan)
   VALUES(v_real_org,'SAMPLE-TEST 0186 real-classified compatibility',false,false,'free');
   UPDATE public.profiles SET org_id=v_real_org WHERE id=v_actor AND org_id=v_source_org;
   GET DIAGNOSTICS v_rows=ROW_COUNT;
   IF v_rows<>1 THEN RAISE EXCEPTION '0186_PROBE_OWNER_AFFILIATION'; END IF;
   INSERT INTO public.claims(id,org_id,dos,claim_number,total_charge)
   VALUES(v_claim,v_real_org,current_date,'SAMPLE-TEST-0186',100);
   INSERT INTO public.claim_lines(id,org_id,claim_id,cpt,charge,units)
   VALUES(v_line,v_real_org,v_claim,'99213',100,1);
   INSERT INTO public.denials(id,org_id,claim_line_id,category,denied_amount)
   VALUES(v_denial,v_real_org,v_line,'other',20);
   INSERT INTO public.appeals(id,org_id,denial_id,letter_category,letter_text)
   VALUES(v_appeal,v_real_org,v_denial,'coding',repeat('Synthetic letter before review. ',10));

   SELECT to_jsonb(d) INTO v_before FROM public.denials d WHERE id=v_denial;
   UPDATE public.denials SET category='coding_bundling',denied_amount=21
   WHERE id=v_denial AND org_id=v_real_org;
   GET DIAGNOSTICS v_rows=ROW_COUNT;
   SELECT to_jsonb(d) INTO v_after FROM public.denials d WHERE id=v_denial;
   IF v_rows<>1 OR v_after->>'category'<>'coding_bundling' OR (v_after->>'denied_amount')::numeric<>21
      OR (v_before-'category'-'denied_amount') IS DISTINCT FROM (v_after-'category'-'denied_amount')
   THEN RAISE EXCEPTION '0186_REAL_STYLE_DENIAL_UPDATE_CHANGED'; END IF;

   SELECT to_jsonb(a) INTO v_before FROM public.appeals a WHERE id=v_appeal;
   UPDATE public.appeals SET letter_text=repeat('Synthetic letter after review. ',10)
   WHERE id=v_appeal AND org_id=v_real_org;
   GET DIAGNOSTICS v_rows=ROW_COUNT;
   SELECT to_jsonb(a) INTO v_after FROM public.appeals a WHERE id=v_appeal;
   IF v_rows<>1 OR v_after->>'letter_text'<>repeat('Synthetic letter after review. ',10)
      OR (v_before-'letter_text') IS DISTINCT FROM (v_after-'letter_text')
   THEN RAISE EXCEPTION '0186_REAL_STYLE_APPEAL_UPDATE_CHANGED'; END IF;

   v_agreement:=public.baa_accept_v20261130(v_real_org,v_actor,
     'SAMPLE-TEST compatibility practice','Synthetic address','1290554124',
     'Synthetic Signer','Authorized representative',v_email,
     '3a76423288d1101c105e75a3c087d53ecc0cdfd92731682f9f56381c0039de6f',
     '192.0.2.1'::inet,true);
   IF NOT EXISTS(SELECT 1 FROM public.baa_agreements b
       JOIN public.baa_acceptance_details d ON d.agreement_id=b.id
       WHERE b.id=v_agreement AND b.org_id=v_real_org AND b.signed_at IS NOT NULL
         AND b.signed_ip='192.0.2.1'::inet AND b.signer_name='Synthetic Signer'
         AND d.client_signature='/s/ Synthetic Signer' AND d.authority_confirmed=true
         AND d.signing_roster IS NULL)
   THEN RAISE EXCEPTION '0186_REAL_STYLE_LEGACY_BAA_INSERT_CHANGED'; END IF;
   -- Exercise the existing deferred completeness guard before undoing the probe.
   SET CONSTRAINTS baa_acceptance_complete IMMEDIATE;
   v_pass:=true;
   RAISE SQLSTATE 'Z0186' USING MESSAGE='0186_EXPECTED_PROBE_ROLLBACK';
 EXCEPTION WHEN SQLSTATE 'Z0186' THEN
   IF NOT v_pass THEN RAISE EXCEPTION '0186_COMPATIBILITY_PROBE_INCOMPLETE'; END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.organizations WHERE id=v_real_org)
    OR EXISTS(SELECT 1 FROM public.denials WHERE id=v_denial)
    OR EXISTS(SELECT 1 FROM public.appeals WHERE id=v_appeal)
    OR EXISTS(SELECT 1 FROM public.baa_agreements WHERE id=v_agreement)
    OR (SELECT to_jsonb(p) FROM public.profiles p WHERE id=v_actor) IS DISTINCT FROM v_profile
 THEN RAISE EXCEPTION '0186_COMPATIBILITY_PROBE_DID_NOT_ROLL_BACK'; END IF;
 RAISE NOTICE '0186_COMPATIBILITY_PASS: denial UPDATE, appeal UPDATE, legacy BAA INSERT; all rolled back';
END $compatibility$;

-- No direct authenticated write privileges are added to any existing table.
INSERT INTO public.audit_log(actor_id,action,entity)
VALUES(NULL,'migration_0186_test_only_workflows','feature_flags');
COMMIT;

-- READ-ONLY POSTCHECKS (only after a separately approved application):
SELECT key,value FROM public.engine_settings WHERE key='uploads.accept_real';
SELECT flag,enabled,rollout_percent,organization_allow_list FROM public.feature_flags
 WHERE flag IN ('changes_0186','adjustments_log');
SELECT o.name,o.is_test,public._changes_0186_enabled(o.id) AS master,
 public._adjustments_log_enabled(o.id) AS adjustments
 FROM public.organizations o ORDER BY o.is_test DESC,o.name;
SELECT relrowsecurity,relforcerowsecurity FROM pg_class
 WHERE oid='public.adjustment_line_reviews'::regclass;
SELECT role,has_table_privilege(role,'public.adjustment_line_reviews','SELECT') AS can_select,
 has_table_privilege(role,'public.adjustment_line_reviews','INSERT,UPDATE,DELETE') AS can_write
 FROM (VALUES('anon'),('authenticated'),('service_role')) r(role);
-- Historical signatures remain NULL; no UPDATE/backfill of retained evidence is performed.
SELECT count(*) AS historical_agreements_without_roster
 FROM public.baa_acceptance_details WHERE signing_roster IS NULL;



/*
COMMENTED UNDO — NOT TO RUN. Requires its own review/backup/go.
This is a non-destructive operational undo: disable the Test additions, restore
both old adjustment entry points, retain roster/review/evidence history, and
return the app code to its prior version. No columns, tables, signatures or
saved PDFs are deleted. Old signed rows are never rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
UPDATE public.feature_flags SET enabled=false,rollout_percent=0,
 organization_allow_list='{}'::uuid[],updated_at=clock_timestamp()
 WHERE flag IN ('changes_0186','adjustments_log');
CREATE OR REPLACE FUNCTION public.adjustment_log_list(p_org uuid)
 RETURNS TABLE(remit_id uuid, claim_ref text, dos date, check_date date, payer text, payer_type text, provider text, cpt text, billed numeric, allowed numeric, paid numeric, contracted_allowed numeric, group_code text, carc text, adjustment_amount numeric, appeal_deadline date, marked_for_reversal boolean, reversal_note text, reversal_updated_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_org IS NULL
     OR NOT public.security_session_valid()
     OR NOT public.can_see_phi(p_org)
     OR NOT public.feature_enabled('adjustments_log', p_org)
  THEN
    RAISE EXCEPTION 'Forbidden' USING errcode = '42501';
  END IF;

  RETURN QUERY
  SELECT
    r.id AS remit_id,
    CASE WHEN c.claim_number IS NULL THEN NULL ELSE '••' || right(c.claim_number, 4) END AS claim_ref,
    c.dos,
    r.check_date,
    coalesce(py.name, 'Unknown payer') AS payer,
    py.payer_type,
    coalesce(pr.full_name, 'Unassigned') AS provider,
    cl.cpt,
    r.billed,
    r.allowed,
    r.paid,
    fs.rate AS contracted_allowed,
    coalesce(adj.grp, d.group_code) AS group_code,
    coalesce(nullif(adj.carc, ''), d.carc) AS carc,
    coalesce(r.adjustment_amount, adj.amt, 0)::numeric AS adjustment_amount,
    d.appeal_deadline,
    coalesce(ar.marked_for_reversal, false) AS marked_for_reversal,
    ar.note AS reversal_note,
    ar.updated_at AS reversal_updated_at
  FROM public.remits r
  JOIN public.claim_lines cl ON cl.id = r.claim_line_id
  JOIN public.claims c ON c.id = cl.claim_id
  LEFT JOIN public.payers py ON py.id = coalesce(r.payer_id, c.payer_id)
  LEFT JOIN public.providers pr ON pr.id = c.provider_id
  LEFT JOIN public.denials d ON d.claim_line_id = r.claim_line_id
  LEFT JOIN public.adjustment_reviews ar ON ar.remit_id = r.id
  LEFT JOIN LATERAL (
    SELECT f.rate
    FROM public.fee_schedules f
    WHERE f.org_id = p_org
      AND f.payer_id = coalesce(r.payer_id, c.payer_id)
      AND f.cpt = cl.cpt
    ORDER BY f.effective_from DESC NULLS LAST
    LIMIT 1
  ) fs ON true
  LEFT JOIN LATERAL (
    SELECT
      nullif(upper(trim(a->>'group')), '') AS grp,
      nullif(upper(trim(a->>'carc')), '') AS carc,
      CASE WHEN (a->>'amount') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (a->>'amount')::numeric ELSE NULL END AS amt
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.adjustments) = 'array' THEN r.adjustments ELSE '[]'::jsonb END) a
    WHERE coalesce(upper(a->>'group'), '') <> 'PR'
    LIMIT 1
  ) adj ON true
  WHERE r.org_id = p_org
    AND coalesce(r.check_date, c.dos) >= (current_date - interval '12 months')::date
    AND coalesce(r.adjustment_amount, adj.amt, 0) <> 0
  ORDER BY coalesce(r.check_date, c.dos) DESC NULLS LAST, r.id
  LIMIT 2000;
END $function$;

CREATE OR REPLACE FUNCTION public.adjustment_mark_reversal(p_remit uuid, p_marked boolean, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_org uuid;
BEGIN
  SELECT org_id INTO v_org FROM public.remits WHERE id = p_remit;
  IF v_org IS NULL
     OR NOT public.security_session_valid()
     OR NOT public.can_manage_actions(v_org)
     OR NOT public.feature_enabled('adjustments_log', v_org)
  THEN
    RAISE EXCEPTION 'Forbidden' USING errcode = '42501';
  END IF;
  IF p_marked AND coalesce(length(trim(p_note)), 0) = 0 THEN
    RAISE EXCEPTION 'Enter a note explaining why to reverse this adjustment';
  END IF;
  IF p_note IS NOT NULL AND char_length(trim(p_note)) > 500 THEN
    RAISE EXCEPTION 'Note must be 500 characters or fewer';
  END IF;

  INSERT INTO public.adjustment_reviews (org_id, remit_id, marked_for_reversal, note, updated_by, updated_at)
  VALUES (v_org, p_remit, coalesce(p_marked, false), nullif(trim(coalesce(p_note, '')), ''), auth.uid(), now())
  ON CONFLICT (remit_id) DO UPDATE
  SET marked_for_reversal = EXCLUDED.marked_for_reversal,
      note                = EXCLUDED.note,
      updated_by          = EXCLUDED.updated_by,
      updated_at          = now();

  INSERT INTO public.audit_log (org_id, actor_id, action, entity, entity_id)
  VALUES (
    v_org,
    auth.uid(),
    CASE WHEN p_marked THEN 'adjustment_marked_reversal' ELSE 'adjustment_unmarked_reversal' END,
    'remits',
    p_remit
  );
END $function$;

INSERT INTO public.audit_log(actor_id,action,entity)
VALUES(NULL,'undo_0186_test_workflows_disabled','feature_flags');
COMMIT;
*/
```
