# Read-only follow-ups — 12 November 2026, 10:01 UTC request

Documentation only. No application/database changes, SQL execution, reload, staging writes, audit, clearance, activation or publication. uploads.accept_real read false.

## 1. Do not clear both Maria matches yet

YES: Review queue saves the decision then automatically calls audit-action republish when still_held=false. The database routine itself does not publish, but the screen does. There is no independent ledger-fix hold. Grouped decisions may also release other runs.

Fresh catalog confirms run_hold_reason checks unreviewed exclusion matches plus monthly monitoring holds only. Fresh run 8af1b3f4-387b-410a-bc96-a096a0116e54 is qa_pending, monitoring_month NULL. Report 31f488e5-1a18-4c81-af4d-ccdf88b9dfa5 has published_at NULL and 'Exclusion list match waiting for admin review'. A qa_pending status does not supply a separate ledger block.

Evidence: src/pages/admin/Exclusions.tsx:186–193,232–242; live admin_review_exclusion and run_hold_reason catalog definitions; src/backend/fns/audit-action.server.ts:249–260; src/backend/fns/run-audit.server.ts:562–621.

Until ledger fix and approval, leave the queue decisions untouched. Do not rely on a failed publication request as a safety gate. No release-blocking change proposed/applied by this task.

## 2. Appeals: only the two proposed condition changes

Both expressions belong to public.appeal_workbench(p_org uuid), RETURNS TABLE; first estimate, second standard_estimate. Not applied.

```sql
-- public.appeal_workbench(p_org uuid): estimate
-- OLD: case when b.cat = 'timely_filing' then null else round(b.ex * coalesce(b.gr, v_over), 2) end
case when b.cat = 'timely_filing' or b.dl < current_date
     then null else round(b.ex * coalesce(b.gr, v_over), 2) end,

-- public.appeal_workbench(p_org uuid): standard_estimate
-- OLD: case when b.cat = 'timely_filing' then null else round(b.ex * v_over, 2) end
case when b.cat = 'timely_filing' or b.dl < current_date
     then null else round(b.ex * v_over, 2) end, v_over
```

Current shared template TAIL in src/lib/appeals/letters.ts:55–57:

> We ask that you reprocess this claim and issue payment of {{DENIED_AMOUNT}}. This appeal is submitted before the appeal deadline of {{APPEAL_DEADLINE}}. The supporting documents listed below are enclosed.

This shared wording can falsely claim on-time submission for late letters; unchanged. Full function and exact undo: docs/reviews/2026-11-12-appeals-deadline/proposed.sql and undo.sql. Earlier projected Summit estimate $1,923.77 with $28.50 past deadline; not recomputed here, saved reports unchanged.

## 3. Six practice-wide keys and undo

Saved proposal uses org+engine+category+'practice-wide'. Engine+category represents the finding type; for all six aged-A/R rows it is org+'ar'+'aged_ar'+'practice-wide'. No names, amounts or title hashes enter identity. Provider-specific rows retain stable UUID identity; no same-name/no-NPI merge. This helper alone does not merge/reset rows or connect to sync.

```sql
-- REVIEW ONLY. No amounts/engine SQL changed; helper is not connected to sync yet.
-- Aged A/R is practice-wide (verified engine_ar), not an unidentified provider.
CREATE OR REPLACE FUNCTION public.recovery_non_line_identity(p_org uuid,p_engine text,p_category text,p_provider uuid,p_npi text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
BEGIN
 IF p_org IS NULL THEN RAISE EXCEPTION 'RECOVERY_IDENTITY_REQUIRED'; END IF;
 IF p_engine='ar' AND p_category='aged_ar' THEN
  IF p_provider IS NOT NULL THEN RAISE EXCEPTION 'RECOVERY_SCOPE_MISMATCH'; END IF;
  RETURN jsonb_build_array(p_org,p_engine,p_category,'practice-wide')::text;
 END IF;
 IF p_provider IS NULL THEN RAISE EXCEPTION 'RECOVERY_PROVIDER_IDENTITY_REQUIRED'; END IF;
 -- A missing NPI uses stable provider row ID, never name matching across reimports.
 -- Even present NPI does not merge two provider rows without separately approved mapping.
 RETURN jsonb_build_array(p_org,p_engine,p_category,'provider',p_provider)::text;
END $$;
REVOKE ALL ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) TO service_role;
-- p_npi reserved for validation/mapping review, not identity guessing. No production invocation.
```

Undo of this NEW helper (privileges revoked and deprecated, not dropped; no data changes):

```sql
-- REVIEW ONLY. This helper did not exist at capture. Undo retires it without touching data.
REVOKE ALL ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) IS 'DEPRECATED after rollback; no callers';
-- Before any sync change, recapture recovery_sync_run; restore exact live body/ACL on rollback.
-- Existing baseline is docs/reviews/2026-11-12-status/ledger-live-definition-undo.sql.
-- No merge/reset SQL claimed complete; preserve six events and provenance before integrating.
```

Rollback MUST be rebuilt immediately before any ledger application, capturing current exact function bodies, owners/grants and all current ledger rows/events, with transaction locks and a reviewed post-change fingerprint. Hourly deadline sweeps create events only on eligible transitions, not necessarily each hour. An old six-event snapshot is not safe as an application-time rollback. Existing ledger-data-undo.proposed.sql also hardcodes counts and 66534.75 identified sum versus the previously reported 46534.75 headline; that discrepancy must be reconciled by fresh capture, not assumed correct. No rollback safety claim is made for that stale script. Audit history must not be erased.

## 4. Existing 835 can be reused; golden certification separate

Fresh file metadata: remittance_835.txt, parsed, 1913 rows, created2026-11-10 11:37:49.652982UTC, SHA prefix4f074e1c. Normal checklist accepts existing parsed835/payment_detail files; no fresh835 is required per audit. Already ingested rows can be reused; removal/reupload is not needed merely to satisfy remittance readiness.

This is NOT proof that the existing full input set reproduces the locked130 lines/$861.02 golden. Full fixture hash/provenance, matching claims/A/R/period and absence of mixed input rows still need read-only certification before an approved rerun. New BAA rollout gate still applies; no audit was started. Existing isolated tests/engine_golden.test.ts intentionally loads a fresh synthetic fixture into a separate target and cannot be pointed at live Summit.

Evidence: upload_checklist in source migration0006; tests/engine_golden.test.ts:1–8,54–58; live files metadata. No active file removal path needed now solely for readiness.

## 5. LEIE HTTPS, historical failure and stage-only approval

Server source uses fetch('https://oig.hhs.gov/exclusions/downloadables/UPDATED.csv') with45s timeout and ordinary runtime certificate validation; no insecure TLS agent/bypass found. Sandbox certificate failure does not establish hosted TLS failure. Hosted successful verified download/deployment parity was NOT checked through a reload.

Fresh history: Nov5 started14:28:52.118258UTC, finished14:28:52.615340UTC, failed497.082ms, LEIE_RELOAD_FAILED, processed_rows0, source_totalNULL. Root cause is UNKNOWN: original transport/HTTP/parser exception not retained. Saved audit alert followed at14:28:58.003286UTC. Do not label historical failure as sandbox TLS or parser sentinel failure without evidence.

Current normal reload CANNOT safely stop after database staging for separate approval: leieStart returns staged saved-part/source/business/person counts, then minute worker writes parts into ref_leie_staging; once offset>=total, leieAdvance automatically invokes leie_activate. Current live activation checks raw completeness then swaps list; reviewed5% guard remains unapplied. Initial 'staged' response is NOT an activation hold.

Smallest coherent proposal: durable awaiting-activation state after final staging, excluded from automatic claim/timeout cleanup; preserve pending rows and block conflicting reloads; return persistent source/person/business/distinct counts and added/removed identity counts; explicit admin fresh-verification/logged activation bound to exact run/version; recheck completeness/5% and atomically activate only after approval. State/claim changes need SQL plus code/UI; not applied. Merely returning early or withholding a button does not prevent worker activation.

Evidence: src/backend/fns/refresh-reference.server.ts:580–606,625–632,683–696,716–738; reference-worker.server.ts:20–26; fresh leie_activate catalog definition and ref_reload_runs history. No OIG fetch/staging/activation performed.

## Verification / risks

SELECT-only catalog/state/history checks and source inspection, not execution testing. Full suite not rerun for documentation-only request; last recorded919passed/19skipped/0failed is historical, not a new result. Latest preview log read build OK. No secrets needed. Only this document was added. Critical risk: clearing final queue matches can release report before ledger fix. Golden completeness, hosted TLS success and Nov5 root cause remain unverified.
