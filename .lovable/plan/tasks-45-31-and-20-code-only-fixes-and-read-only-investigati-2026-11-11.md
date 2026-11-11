# Tasks 45, 31 and 20 — code-only fixes and read-only investigation

## Scope and safety
- Real uploads checked OFF. No migrations, database writes, prompt-version changes, reloads or publication.
- Preserve audit SQL, all 13 checks, audit math, existing access policies, design and Summit golden.
- Tables added: none. Existing tables read only: organizations, column_mappings, audit_runs, ai_reviews, encounters, qa_review_sessions, engine_settings and reference/error history.

## 1. Saved column mappings
- Change the shared active file parser so mapping reuse matches header signature, report type and the practice's PM system when that system is known.
- Normalize case and surrounding spaces. Treat absent/blank, Unknown and Other PM selections as unknown; only these may use signature-based fallback, still respecting report type and organization scope.
- Never fall back to a different PM when a known PM has no matching mapping. Resolve report type before selecting a mapping; ambiguous files continue through the existing Match columns flow.
- Preserve practice-first selection and global templates without letting five newer wrong-PM candidates hide a matching template. A failed PM lookup must not become an unknown-PM fallback.
- Keep mapping saves and schema unchanged. Verify the retained legacy parser is not an active caller before deciding whether a source mirror is necessary.

## 2. Admin dashboard costs and response time
- Extend the existing admin-only aggregate response and dashboard display, reusing its 30-day period and current access checks.
- Tier 2: calculate configured-rate cost per fully measured completed audit: input/output token cost plus recorded active coder minutes multiplied by the configured minute rate. Use the same run-linked cohort for costs and denominator, show contributing audit count, and do not silently replace missing active time with elapsed time.
- Read the three existing engine_settings prices. Current values are $3/million input tokens, $15/million output tokens and $0.75/coder minute; do not change them. Round only for display.
- Tier 1: show **No data yet**. Existing narrative execution discards token usage, so historical narrative cost cannot be calculated truthfully under the existing-data-only instruction. Do not estimate tokens from narrative text or add telemetry writes.
- Show the existing nearest-rank AI p95 explicitly as recorded chart-review response time (30 days), including sample count. Narrative response times are not recorded and must not be implied.
- Empty/missing measurements or prices show **No data yet**; read failures keep the existing unavailable diagnostics. Return aggregates only, never notes or patient identifiers. This extends existing admin telemetry, not a new product feature or switch.

## 3. LEIE finding — read-only
- Fresh history confirms failure at 2026-11-05 14:28:52.118258 UTC, ending 14:28:52.615340 UTC: 497.082 ms, zero processed rows, no persisted version/total, LEIE_RELOAD_FAILED.
- Fresh active-list metadata still shows the Nov 3 version with 80,583 rows. No reload will run.
- Exact cause is not recoverable from that generic record. No matching historical database logs were returned; runtime logs cover only the last hour. Previously observed local certificate failures do not prove the Nov 5 cause.
- Current code already tracks download/body/parse/stage/progress failures, but loses HTTP status and the cron wrapper can collapse codes. Propose, without implementing, bounded run-linked stage/status/transport-class/duration/release diagnostics and preserving fixed codes through cron, then separately approved hosted connectivity and staged-worker verification. Never disable TLS validation or log bodies, arbitrary exception text or credentials.

## Files and automated checks
- Expected application files: src/backend/fns/parse-file.server.ts, src/backend/fns/admin-control.server.ts, src/lib/ai-metrics.ts, src/lib/admin/control-center.ts, src/components/admin/ControlCenter.tsx; only add a small pure matching helper if needed for direct tests.
- Mapping tests: same PM, wrong PM, unknown-only fallback, report-type isolation, organization precedence, matching candidate beyond five mismatches, and PM-read failure.
- Cost tests: concrete configured-rate arithmetic, run/tier cohort isolation, active-minute conversion, incomplete measurements, legitimate zero, missing/invalid prices, empty cohort and nearest-rank p95.
- Run focused and full suites using their existing runners; check preview diagnostics and synthetic dashboard rendering at 390/1024/1440 in light/dark without production writes.
- Document files changed, test counts, LEIE evidence and limitations. Real authenticated acceptance remains limited by the known preview session restriction; synthetic checks will not be reported as genuine admin acceptance.

## Approval
Wait for Fiza's go before application code changes. The read-only LEIE finding above is already established; no reload fix is authorized here.