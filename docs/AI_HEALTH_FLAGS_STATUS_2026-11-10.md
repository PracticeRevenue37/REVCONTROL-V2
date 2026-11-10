# AI health, flags and synthetic comparison — 10 November 2026

## Delivered in preview

- Both AI health readers now include completed admin connection tests and completed chart/summary outcomes through one parser. The newer successful test supersedes older failure evidence; a later failed test or chart call supersedes success. History remains untouched. The card explicitly distinguishes an accepted connection test from chart quality.
- Missing product flags now render OFF/0 instead of implying Enabled/100%. Existing persisted flags are not changed. Synthetic browser verification through the intercepted authenticator dialog proved that saving AI connection test sent exactly one flag request, kept the unrelated billing draft, and did not modify billing/Quick Wins stored fixture values. There was no reproduced all-flags-save bug.
- The bounded offline runner now supports exact hash-verified v1/v3 snapshots, strict chart-output validation, TP/FP/FN, per-class precision/recall, nearest-rank p95, tokens and verified standard token prices. No database dependency, certifications or promotions.

## Actual AI run — STOPPED

V1 and v3 bodies are identical (1,751 characters; MD5 `c348e27814ea6f9c616e9f44cf29d25f`), and both use `claude-sonnet-4-5`.

The direct Anthropic synthetic-only run stopped at **v1 case 7, SCHEMA_INVALID**. Six earlier responses passed strict output validation. V3 was not started; no retry or prompt correction was made after the failed check. No provider body/chart output was printed or saved in the report. Exact invalid field is unverified.

| Version | Overcoded E/M precision/recall | Undercoded E/M precision/recall | Unsupported modifier25 precision/recall           | p95                      | Result                        |
| ------- | ------------------------------ | ------------------------------- | ------------------------------------------------- | ------------------------ | ----------------------------- |
| v1      | Unavailable: interrupted       | Unavailable: interrupted        | Unavailable: interrupted and no positive coverage | Unavailable: interrupted | Stopped, case7 invalid schema |
| v3      | Not run                        | Not run                         | Not run                                           | Not run                  | Not run after failure         |

Known usage from seven responses: **7,987 input / 7,181 output tokens**, estimated ordinary token spend **$0.131676** at verified Sonnet 4.5 standard input $3/million and output $15/million. This is partial provider-token spend, not an invoice, completed-run cost or audit/recovery money. Price source: https://platform.claude.com/docs/en/about-claude/pricing .

The unchanged 20-note fixture includes three overcoded and two undercoded cases, but **zero unsupported billed modifier25 positives**. It tests supported/missing modifier25, not recall for unsupported25. A separate approved synthetic positive fixture is required; do not invent a 100% recall or silently relabel existing cases. Diagnosis/retry after the failure needs approval; thresholds/expected answers remain locked.

## Today's flag attribution

All retained `feature_flag_saved` records identify **Fiza's account**, not proof of the person clicking:

09:23:19.462869, 09:23:45.752249, 09:27:49.454048, 09:30:18.137627, 09:33:40.377027, 09:34:08.394121, 09:34:26.398949, 09:36:37.552049, 09:36:50.490502, 09:37:02.769722 UTC.

The deployed routine logs no flag name, prior values or new values. There is no lawful factual mapping from these ten timestamps to individual flags. The routine updates only its selected `p_flag`. Proposed future attribution is in `FLAG_AUDIT_PROPOSED_2026-11-10.sql` with exact captured rollback `FLAG_AUDIT_ROLLBACK_2026-11-10.sql`; both are unapplied.

Read-only state: AI connection test ON/100%; status page OFF/98%; billing OFF/100%; Quick Wins OFF/100%; free-report trim ON/100%; Summit demo ON/0%. Real uploads OFF. No setting was written by this task.

### Required manual reset

Admin → Product operations → Feature flags: for **status page, billing and quick wins**, leave Enabled unchecked, set Rollout % to **0**, and click that row's **Verify & save**, completing the fresh authenticator dialog. Repeat only those three rows. Keep AI connection test unchanged. Actual reset could not be performed without a valid admin session plus fresh authenticator proof; no privileged SQL bypass was used. A 0% rollout does not itself clear an allow-list; disabled state still denies access.

## Retirement and canonical recovery

Official lifecycle evidence filled in `AI_RETIREMENT_EVIDENCE_2026-11-10.md`: Sonnet4.5 snapshot retires **30 Nov2026**; Sonnet5.5 is active and retires **not sooner than28Sep2027**, not an exact announced retirement. Source https://platform.claude.com/docs/en/about-claude/model-deprecations . Database settings remain unchanged; schema/configuration work needs a fresh backup, full SQL/rollback and separate SQL go, not the older combined LEIE package.

`canonical_recovery` is a declared default-OFF switch with **no wired financial implementation**. It does not fix duplicate ledger entries. Approval must cover full canonical identity, observations/evidence, idempotent sync and consumers, lossless duplicate manifest with Identified before/after and report reconciliation, exact rollback and disposable golden/RLS/payment/replay acceptance. Unknown aggregate membership or overwritten payment evidence must fail closed. Then fresh backup plus exact SQL go, with flag enablement only after acceptance. **Do not republish reports to test summaries.**

## Tests, files and unchanged scope

- Vitest **742 passed /4 skipped /0 failed**; Bun **6 passed**; Python **6 passed**; Node bridge safety **6 passed**: **760 safe tests passed,4 skipped**. Nine new unit tests. Synthetic flag browser **1 passed**. Existing skip set unchanged; isolated golden/DB/staging were not run. Preview latest build OK.
- Lint unchanged: **0 formatting errors,46 explicit-any errors,52 warnings**; no rule disabled. Theme-locked CSS remains untouched; not a repo-wide formatter-clean claim.
- Changed app files: `src/lib/ai-connection.ts`, `src/backend/fns/_shared/health.server.ts`, `src/backend/fns/admin-control.server.ts`, `src/lib/admin/control-center.ts`, `src/components/admin/ControlCenter.tsx`, `src/lib/product-operations.ts`.
- Tools/tests: `tools/tier2_model_compare.ts`, `tools/chart-comparison-metrics.ts`, `tests/ai-health-latest.test.ts`, `tests/flag-default-safety.test.ts`, `tests/chart-comparison-metrics.test.ts`, `tests/flag-safety.browser.py`.
- Docs: this report; retirement evidence; flag audit proposed SQL and rollback; `docs/PROJECT_RECORD.md`; `roadmap.md`; approved plan archive.
- No new secret required; existing encrypted Anthropic key used only for authorized synthetic calls. No SQL/migrations applied, flag writes, engine SQL/math/RLS/theme changes, patient-data calls, report republish, recovery mutation, prompt promotion or publication.

Open: invalid-output diagnosis/retry and unsupported25 fixture approval; authenticated three-flag reset; exact SQL go/backup/disposable tests for future audit/configuration changes; canonical ledger package. The AI health change is preview-only; the published dashboard remains unchanged because publication was forbidden.
