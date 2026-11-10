# Certified coder QA — complete the missing quality gates

## Existing functionality to retain

The app already has the QA review and queue, model-confidence display, exact-span verification, A/E/R/N actions, required rejection reasons, active-time tracking, prompt-attributed decisions and agreement/rejection metrics. It also has a database promotion guard at E/M 90% and procedures 95%.

Two important gaps remain: the AI does not reliably produce/store the exact spans consumed by highlights, and the staging regression script does not write trusted certification for prompt promotion. Existing checks must be exercised, not presented as proven acceptance.

## Changes after go

1. **Verified evidence:** extend the existing direct-Anthropic chart-review result with per-finding character spans and exact quoted text. Validate against the same de-identified note sent to Anthropic, retain the review attribution, and revalidate against the note displayed to the coder. Drop mismatches, out-of-range and ambiguous spans; never fuzzy-match or invent evidence. Preserve existing findings, codes and dollars. Keep confidence labeled as model-reported, not measured accuracy.
2. **Keyboard QA:** reuse the current screen and dialogs. Complete any save/focus/pending-state gaps so A accepts, E edits, R requires a reason and N completes only eligible encounters before advancing. Preserve second-review and publication gates. Record active encounter time through the existing session service; typing in fields must not trigger shortcuts.
3. **Learning and coder queue:** retain existing prompt-version/finding-type decision history and aggregated rejection categories. Verify first-decision agreement, personal throughput and timing, with due-date ordering against three business days. Use the existing weekend-excluding UTC deadline; no holiday calendar was supplied. No automatic retraining or prompt activation.
4. **Trusted regression:** reuse Prompt 6's fixed synthetic set and scorer. Evaluate the inactive candidate through the same direct-Anthropic execution model, using a bounded one-job-at-a-time queue. Store server-certified counts, prompt/execution-model identity, fixture hash and scorer version. Promotion must fail closed for E/M below 90%, procedures below 95%, empty/failed/incomplete/stale results or mismatched candidate/model. Preserve the currently active prompt; promotion remains an explicit, fresh-authenticator-protected, audit-logged admin action.
5. **Controls:** add only missing Product switches, default OFF, and reuse existing Complete/Tier 2 plan checks and Unlock screen. No switch activation or publishing.

## Tables and pages

- Reuse `ai_reviews`, `findings` evidence metadata, `qa_reviews`, `qa_review_sessions`, `prompt_versions` and `prompt_regressions`; no duplicate QA tables.
- If the existing queue cannot safely hold prompt evaluations, propose only a prompt-evaluation job/lease table with explicit grants and deny-by-default, role-scoped access.
- Pages: existing QA Review, QA Queue and Admin AI Prompts; existing components only. No theme, colors, fonts, spacing, layouts, global CSS or shared UI changes.
- Do not modify audit-engine SQL, the 13 checks, dollar calculations, existing RLS or the Summit golden fixture. Evidence persistence must be additive and outside locked finding-generation calculations.

## Database approval gate

After implementation go, prepare complete proposed SQL and a touched-object list before any database change. Request a fresh backup, show the full SQL, then wait for a separate go to apply it. Prior backup confirmations are not reused. Do not apply or certify against shared Summit as a substitute for disposable CI.

## Automated acceptance

- Exact-span cases: correct sentence, Unicode offsets, altered text, redacted text, overlaps, ambiguous repeats and missing evidence. Assert every displayed highlight is an exact slice of the displayed synthetic note.
- Keyboard-only synthetic journey: accept, edit and save, reject with blank reason blocked, reject with reason saved, next encounter; verify decision attribution and timing read back. Preserve second-review and incomplete-encounter blocks.
- Concrete promotion thresholds: 89/100 E/M blocked; 90/100 E/M and 94/100 procedures blocked; 90/100 and 95/100 eligible; fractional below-target percentages never rounded up. Add direct-write/create-active bypass, stale fixture/model and failed-latest certification tests.
- Disposable SQL: coder quality, role-isolation matrix and golden engine; extend isolation coverage for any new object. No production fixtures or patient data.
- Full existing unit suites and synthetic UI at 390/1024/1440 in all themes. Genuine signed-in staging acceptance and real direct-Anthropic synthetic evaluation are reported separately from mocks.

## Safety and evidence

Chart text stays in the existing authorized de-identification path and direct Anthropic account covered by the signed BAA—never the AI gateway, logs, email, Zoho or analytics. Secrets remain server-only. Isolated staging/CI and a working Anthropic connection are required for acceptance; unavailable prerequisites remain explicitly NOT RUN. The current read confirmed real uploads OFF, so planning may continue in Main.

Deliver a file/migration inventory, full test counts and remaining risks. Nothing published, no automatic prompt promotion, no switches enabled.
