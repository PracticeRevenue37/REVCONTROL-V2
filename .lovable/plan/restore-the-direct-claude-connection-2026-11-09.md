# Restore the direct Claude connection

## Scope and approvals

- Repair Tier 2 chart review and report summaries before 30 November 2026. Keep both on the existing direct Anthropic account covered by the BAA; do not move either to the AI gateway.
- No implementation until Fiza says **go**. Never publish or change audit engine SQL, the 13 checks, dollar math, existing RLS, or Summit golden inputs.
- Recheck `uploads.accept_real` before implementation. If ON, stop: database changes require drafts and GitHub checks.

## Key and shared model setting

- `ANTHROPIC_API_KEY` is already set in the secrets vault. After approval, open its secure replacement form so Fiza enters the new key herself. Never display or inspect the value or anything derived from it.
- Use one shared server model setting for Tier 2, report summaries and the connection probe. Target current direct-API model `claude-sonnet-5-5`, documented by Anthropic; verify access with the new key using only a fixed synthetic prompt.
- Update the existing `src/backend/fns/_shared/ai-models.ts` and both callers. Remove conflicting per-feature environment/prompt-model selection from these execution paths, so stored historical prompt metadata cannot silently select an old model. Preserve prompt text, attribution, de-identification and number verification. Leave Audit Guide and appeals untouched.

## Admin > AI prompts

- Add **Test connection** to the existing page. Reuse the existing authenticated admin service and fresh two-step protection; record the action through the existing hash-chained log.
- The server sends a fixed non-patient test prompt with the shared model and a bounded timeout. No chart, report, practice or user input enters this request.
- Show **OK**, or safe plain-language remedies for missing/rejected key, unavailable model, permission/billing problems, rate limit, timeout or connection failure. Never echo provider response bodies, credentials or patient text.
- Keep the new control behind a default-OFF Product switch using the existing flag mechanism, and preserve existing plan gates for review and summaries. The probe must not resume queues or count as the run-specific passing preflight.
- Preserve all three themes, phone layout and accessible loading/result states.

## Tables and files

- No new tables and no existing policy changes.
- Existing `feature_flags` may need one default-OFF switch entry; existing activity logging records the protected test action. Inspect the existing configuration workflow first. Before any database write, ask for a backup, wait for **backup done**, show the complete SQL, and wait for a separate **go**. Do not activate stored prompt versions as a shortcut.
- Pages: `src/pages/admin/Prompts.tsx` and its existing route wrapper only if needed.
- Server: shared model configuration, `chart-review.server.ts`, `run-audit.server.ts`, and the smallest existing admin service/security registration changes needed for the probe.
- Record the shared model architecture in `AGENTS.md` and the verified outcome/date in `docs/PROJECT_RECORD.md`; maintain `roadmap.md`.

## Safeguards and tests

- Preserve the de-identification pre-check, one-job review queue, back-off **1/5/15/60 minutes**, single admin alert, empty-queue no-call rule, and existing one-hour AI-health gate.
- Add synthetic tests for one model selection across both callers/probe, admin-only access, fixed prompt only, success and safe error mapping. Confirm no secret/provider body appears in output or logs.
- Rerun synthetic Tier 2 and report-summary tests, including retained number checks and failure fallback. Test back-off and single-alert invariants at concrete values.
- Run the full suite with its existing separate-runner tests; report passed/failed/skipped counts and stop on failure.
- After secure key replacement, run only the fixed non-patient connection check. Any model-quality evaluation uses synthetic TEST fixtures and the existing comparison harness, never real notes or automatic queue restart. Report accuracy against the existing promotion thresholds, not just HTTP success.
- Database-dependent isolation/golden checks run only on an authorized disposable target; report a blocker rather than substitute a live database. Golden target remains **130 lines / $861.02**.

## What is not done yet

No key replacement, model change, AI request, database write, test run or publication. A passing connection does not by itself prove Tier 2 accuracy or resolve account BAA/billing eligibility.
