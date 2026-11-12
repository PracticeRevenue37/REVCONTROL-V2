# Read-only follow-up — cron, migration mirror, idle timeout and exports

Reviewed 12 November 2026, following Fiza's 10:16 UTC request. Only this document was added. No application, SQL, schedule, credential, flag, audit, activation or publication changes. Fresh read: uploads.accept_real = false. Catalog/source inspection only; no patient rows read.

## 1. Cron: PostgreSQL capability versus supported execution here

**Technically yes in PostgreSQL:** a privileged SQL deployment can register a named pg_cron job whose command is `SELECT public.call_app_job('monitoring-monthly');`, at the current cadence `0 6 3 * *` (06:00 UTC on the third each month). Existing repository migrations contain this pattern, e.g. 0041_data_connectors and 0048_sam_daily_extract in drizzle/migrations. The existing call_app_job reads app_private.cron_config at execution time and posts to /api/public/cron/<job>; no literal credential is needed in the job command.

**Not a supported migration-tool action here:** the migration tool is DDL-only, and platform instructions require structured tools for managed HTTP schedule configuration; a SELECT cron.schedule wrapping an HTTP callback is not a SQL-only database task. Therefore historical precedent proves database capability, not that the current Lovable migration tool supports installing this replacement. The earlier blanket statement that the database cannot do it was too broad. No creation/conversion was attempted in this review.

The other seven jobs are NOT all the same direct call_app_job pattern. Some execute SQL-only reminders/MFA checks, and audit-worker calls a wake function that conditionally uses call_app_job. Schedule metadata confirms 8 active jobs; job 6 is the managed monitoring callback with target /api/public/jobs/monitoring-monthly and body {"kind":"monthly"}.

Required coordinated changes for the requested private-token replacement, if an approved installation mechanism becomes available:
1. Add monitoring-monthly to the private cron route and dispatch the existing runMonthlyMonitoring implementation. It is absent from JOBS today; that path currently returns 404 before checking any credential.
2. Pause/delete managed job 6 before activating a separately named replacement, preventing two schedulers from running the same monthly work.
3. Remove the managed /api/public/jobs/monitoring-monthly route, publish paired code, then rotate the private token only after approved backup/SQL. Do not remove the shared generated auth helper or unrelated jobs.
4. Verify schedule delivery and monitoring outcome separately; scheduling acknowledgment is not proof of work.

### Does any remaining route accept the managed job token?
Source search found exactly ONE application caller of authenticateCronRequest: /api/public/jobs/monitoring-monthly. Removing and publishing that route leaves **no source route using the managed cron verifier**. /api/public/cron/$job accepts the private database token (or the explicit server service credential), not the managed credential. Other service routes use user/system/service-specific authentication, not authenticateCronRequest. Generated helper remaining on disk does not expose an endpoint. This is source-based, not a credential-bearing live probe; no tokens were read or sent. Until the removal is published, the old published route still exists. Rotating app_private.cron_config alone does not revoke the managed credential.

### Cloud screen pause/delete
Verified location: More → Database → Manage → Jobs; select monitoring-monthly, id 6. **Screen pause/delete controls are unverified:** available Lovable documentation confirms the location, not those controls; this sandbox cannot inspect the authenticated editor screen. Do not claim a visible Pause/Delete button was checked. Backend operations are supported: pause via cron.alter_job(active := false), managed deletion via the structured delete_http_schedule tool. No operation was run. If the removed target remains scheduled, its next call fails with 404/no monitoring work; no application alert is guaranteed because the removed handler cannot log the failure.

## 2. 0151 mirror location

Confirmed mirror: `supabase-source/migrations/0151_chart_review_ai_manual_fallback.sql`.
- Not in `supabase/migrations`; that directory does not exist in this checkout. supabase contains config.toml only.
- Not in the Lovable/Drizzle migration input folder. drizzle.config.ts sets out to `./drizzle/migrations`.
- Already-applied original: `drizzle/migrations/0150_chart_review_ai_manual_fallback.sql`; the Drizzle journal has the original, not a new 0151 mirror entry.
- Both files SHA-256: `f80176edf8ea7acfe36a0826917564836bfccaa22972054cd4f70ef37ed93f29`.
- tests/migration-mirror-and-appeals-export.test.ts compares these folders byte-for-byte; it does not execute SQL.

**Qualification:** supabase-source is not execution-inert in every environment. .github/workflows/migrations.yml copies its files to ci/supabase/migrations and pushes them to a separately configured STAGING backend on a main push when three staging secrets exist; CI also uses mirrors for disposable DB acceptance. There is deliberately no production push job. This mirror does not reapply the migration to Lovable Cloud by being present, but can participate in staging/CI. Repository secret readiness and staging applied history were not inspected.

## 3. Existing session check and proposed idle enforcement

### Installed today
public.security_session_valid() EXISTS: SQL, STABLE, SECURITY DEFINER. It validates signed session_id/user against auth.sessions, creation within 12 hours, not_after, and explicit revocation. **It has no server-side idle deadline today.** Neither security_note_activity nor security_require_owner_mfa is installed.

Checked in:
- 69 live RLS policies referencing it, including the common restrictive security_session_max on claims, claim_lines, remits, files, reports, chart_notes, sample_encounters and other protected tables.
- Live functions directly containing the check: dq_can_read, enterprise_brand, enterprise_manage_org, enterprise_member, enterprise_report_summary, feature_enabled, internal_aal_ok, is_support_staff, log_report_view_once, report_for_viewer, report_release_visible, report_version_history, run_opportunity_totals, scrub_can_access, security_active_sessions, security_require_step_up, security_write_rate, submit_product_note.
- Server shared authenticatedSecurity in src/backend/fns/_shared/security.server.ts calls its RPC before protected services; security_require_step_up also uses it.
- Browser AuthProvider reads it every 15 seconds while not in the idle warning window. This is a READ, not an activity write.

### Once per query?
**No. 0 of the 69 direct-reference policies wraps this call as `(select public.security_session_valid())`.** The typical live expressions are `security_session_valid()` in USING and WITH CHECK. The earlier approximate SELECT search would have misclassified unrelated nested SELECTs in partner_brand_read/releases_signed_in_read; those do not wrap the session call. STABLE does not guarantee one evaluation per query. No EXPLAIN/per-row measurement was run.

The existing idle proposal leaves policies unchanged, so it inherits this performance risk. Wrapping appropriate caller-independent session predicates could request an init-plan evaluation, but would be a separate policy change requiring Fiza's explicit approval, exact captures and isolated role/performance checks. It was not made or silently added.

### Roles and limits
| Role | Current browser idle | Current server idle | Proposed server idle |
|---|---:|---|---:|
| admin | 15 min | None; 12-hour absolute maximum | 15 min |
| coder | 15 min | None; 12-hour absolute maximum | 15 min |
| sales | 15 min | None; 12-hour absolute maximum | 15 min |
| practice_owner | 60 min | None; 12-hour absolute maximum | 60 min |
| practice_member | 60 min | None; 12-hour absolute maximum | 60 min |

Group/partner membership is not another app_role; the user's underlying app_role determines proposed idle duration. Anonymous users have no valid user session; system/service jobs retain explicit system authorization and do not report human activity. Invalid/missing session cannot be revived by an activity RPC.

### Activity write frequency
**Today: zero writes by an activity reporter; it is not built.** Earlier proposal said throttled but did not specify an interval. For review, proposed concrete cadence: initialize once after successful sign-in; thereafter at most one write per 60 seconds per signed session while genuine interaction has occurred. Idle/background polling/token refresh produce zero writes. Coalesce same-session tabs and await an eligible pending activity verification before foreground access; do not send a timestamp supplied by the browser. Enforce the throttle server-side too: the saved draft RPC presently updates on every invocation and needs that additional condition before this frequency can be promised. This cadence is a proposal, not an approved/installed rule. Preserve 15/60-min cutoffs and 12-hour maximum; old sessions without records may need deliberate fresh login at rollout.

## 4. Export and API-key coverage inventory

**Current helper coverage: NONE.** security_require_owner_mfa is not installed and no source caller exists. “Planned yes” below means a necessary caller in the complete future change, not something already enforced. Authenticated roles remain tenant/assignment/plan constrained. O = practice_owner; M = practice_member; C = authorized coder; A = admin; S = sales. C generally needs applicable assignment; A/C/S retain internal MFA/session requirements. No proposed guard grants a new role access.

| Path / action and source | Current data and roles | Existing check / required owner-MFA coverage |
|---|---|---|
| Report underpayment/denial CSV: report_appeal_list(p_run,p_kind); pages/portal/Report.tsx | Claim numbers, DOS, CPT, payer, line amounts; O/M/C/A via can_see_phi, not S; plan gates also apply | Installed RPC has fresh security_require_step_up + audit. Planned YES in this RPC before reading/returning; preserves query/math. |
| Live report PDF including Appendix B and Tier 2/no-appendix: useRcmPdf in RcmPrintCopy.tsx; RcmReport print action | Authorized report viewers; published/trimmed practice report constraints; appendix O/M/C/A, not S | Browser ensureStepUp + log; Tier 1 appendix also calls report_appeal_list. Planned YES via fresh server export authorization for EVERY PDF path, including paths with no appendix. Cached payload alone must not authorize download. |
| Report JSON/payload: report_for_viewer, report_version_history; direct reports table | RPC: O/M/C/A via can_see_phi, published/released and plan trimming. Direct reports_read is is_member, which can include assigned S, subject to restrictive publication/plan/session policies | Current ordinary read is NOT an export-specific TOTP gate. Planned dedicated data-export RPC must call helper; do not add mandatory MFA to all normal report viewing without approval. Direct bulk access remains a bypass unless separately restricted. |
| Audit opportunity CSV: components/report/AuditOverview.tsx | Aggregate buckets only, cached report payload, no patient identifiers; roles already able to view that report | No fresh server check/log in this download. Planned YES for complete owner export-action policy using server authorization, although not patient-row bulk. |
| Tier 2 sampled encounter list: /api/public/fn/tier2 action=list; Tier2Sample CSV | Decrypted patient account list, DOS, provider, codes; own-practice O/M and authorized internal C/A, not S | Session/visible run, practice/reviewer check, view audit; CSV uses cached list. Planned YES at server list/export boundary (bulk decrypted accounts) plus dedicated fresh CSV authorization; not merely button verification. |
| Source-file download: /api/public/fn/get-download-url; admin OrgDetail and any downloadProtected callers | Original files may contain full PHI; O/M/C/A through files can_see_phi RLS, not S | Shared fresh step-up, validated file + RLS, audit before 60-second signed link. Planned YES before link creation. Storage signed URL is a bearer capability until expiry; helper must be checked when issued, not after download. |
| Appeals status CSV: appeal_status_export; AppealsWorkbench.tsx | Masked claim refs, payer/CARC, amounts/status/deadlines; LIVE can_manage_actions permits O/M and member reviewer C/A; not S | Current installed definition has NO explicit step-up; old narrative claiming it did was incorrect. Saved proposal adds helper. Planned YES server-side. |
| Appeals letter PDF / up to 100-letter ZIP: /api/public/fn/appeals action=download | Decrypted patient name/account in filled letters; live ROLES includes O/M/C/A and per-source authorization; not S | Server step-up + source permission + audit before returning files. Planned YES before source decrypt/output. |
| Payer contract variance CSV: /api/public/fn/contracts action=export | Masked line refs, CPT, month, payer, amount/variance; O/M/C/A via scrub_can_access; not S | Server session + access + fresh step-up + audit. Planned YES before dashboard rows/output. |
| Claim scrub correction CSV: /api/public/fn/claim-scrubber action=export | Masked claim refs, CPT/corrections; O/M/C/A via scrub_can_access; not S | Server step-up + scoped reads + audit. Planned YES before data retrieval/output. |
| Data-quality issues CSV: data_quality_issues paginated by DataQuality.tsx | Masked claim refs + DOS/CPT/issues; O/M own org, A, explicitly assigned C with MFA; not S (S summary access is counts only) | dq_can_read/session gate; browser audit afterward ignores logging failure. Planned YES in dedicated export RPC before paged output; preserve normal diagnostic reads. Fail export if mandatory audit fails. |
| Recovery ledger CSV: recovery_list cached in RecoveryLedger.tsx | Masked claim refs, payment evidence, owner/notes; can_manage_actions O/M/C/A, not S | No fresh verification/download audit in current cached CSV. Planned YES with fresh server export DTO/audit, not only cached browser data. |
| Recovery ROI PDF: RecoveryLedger.tsx / lib/recovery/roi-pdf | Aggregate figures, no patient identifiers; same recovery-authorized roles | Cached aggregate PDF, no fresh export verification. Planned YES server authorization for comprehensive export-action policy. |
| Organization API key creation and replacement: /api/public/fn/enterprise action=key-create, replace_id; enterprise_key_write | Org owner, A, explicitly authorized group/partner admin membership via enterprise_manage_org; plain M/C/S have no right absent that separate membership | Enterprise currently returns 503 ENTERPRISE_DISABLED. If enabled later: fresh step-up + signed aal2 already required; planned YES on caller-bound user DB before privileged writer. Writer cannot call caller-session helper on service identity. Existing ACL/dependency blocker remains; do not widen it here. |
| Group/partner report summaries and external API: /api/public/v1/audits[/id], /findings/id, /reports/id/pdf-link, /pdf/ticket | Published numeric/aggregate summaries ONLY, never patient bulk; group/partner permissions or hashed key with scoped/expiry/revocation check | Enterprise OFF (503). NOT a security_require_owner_mfa call on each API GET: these are machine credentials, no owner's signed session. Require helper at key creation/replacement and user-triggered export authorization; maintain summary-only safe DTO and scopes for API. |
| BAA signed PDF: /api/public/fn/baa-download | Legal signer/business details, not patient bulk; O own org and A | Server download step-up, org/RLS and audit. Planned YES if owner's “exports” policy covers all protected downloads, as earlier plan did. No change to signed agreement content. |

### Critical existing access discrepancies, not fixed here
- Standing project rule says Appeals is coders/admins only. Live appeal_status_export uses can_manage_actions, which permits practice O/M; live appeals server ROLES also permits them. **Do not describe staff-only access as currently enforced.** This review does not widen or repair roles. A separate reviewed role correction is needed if staff-only remains authoritative.
- Direct Data API SELECTs remain a bulk-return path even without a CSV button: claims, claim_lines, remits, denials, sample_encounters, chart_notes use can_see_phi (O/M/C/A), ar_snapshots uses is_member (may include assigned S), reports uses is_member plus restrictive gates. Existing RLS grants and predicates govern them; no owner export MFA check exists there. Ordinary-read vs export cannot be reliably distinguished by a requester's intent. An RPC-only bulk boundary or explicit permission change would need a separate approved SQL plan; the current helper proposal alone cannot claim “every possible bulk patient-data path protected.”
- Browser print/save/copy of already-visible data cannot be blocked by a server download guard. App export actions can be protected; already downloaded files cannot be recalled.
- chart_notes currently returns encrypted stored text, while Tier 2 list and appeal downloads actively decrypt account/name fields. These boundaries must be distinguished in tests without reading actual patient content.
- Public OpenAPI download, blank upload templates, MFA recovery-code text, audit-log CSV and Audit Guide transcript download are not patient-bulk/key-creation paths. They retain their separate authorization/security policies; no unrelated change is proposed.

## Verification and remaining risk
Fresh schedule metadata, function definitions, policy expressions, roles, source-file searches, mirror hashes and migration workflow were read. No credentials, patient rows, Cloud editor mutation or outbound job call were used. No tests or build were rerun for this document-only review; previous suite results are not presented as new validation. Jobs UI action controls, staging secret readiness, hosted delivery and actual PostgreSQL evaluation counts remain unverified. Proposed idle/export work is incomplete until every selected server boundary, caller identity, auditing and synthetic isolation test is paired and approved. No SQL is to run from this document.
