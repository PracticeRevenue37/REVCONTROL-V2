# Task 12: exact-code chart-review comparison

## Scope
- Keep the uploaded answer key unchanged at `docs/tier2_regression_set_v2.json`; its 204 cases, notes and order match the original set.
- Run existing chart-review v1 (active Sonnet 4.5) and v2 (inactive Sonnet 5.5) against the same 204 cases in file order, using the direct Claude account and synthetic de-identified notes only.
- No migrations, prompt edits or activation, audit reruns, settings changes, or publication.

## Scoring
- E/M: supported code must match; null expected code requires unsupported variance. Gate: 90%.
- Procedures: match each expected line's supported CPT and units. Gate: 95%.
- Modifier 25: supported boolean agreement across the 112 applicable cases.
- Precision/recall: apply Fiza's resolved variance rule to both expected and returned overcode labels (overcode **or unsupported** means positive). Preserve the uploaded boolean labels but record this scoring override; it resolves 62 conflicting labels. Undercode and unsupported modifier 25 use the supplied flags.
- Missing/invalid results count as agreement failures; report their coverage separately rather than treating failed calls as negative flag predictions.

## Execution and records
- Adapt the existing comparison/checkpoint machinery minimally for this answer key and file order. Preserve strict schema, single repair, transport retry limits, evidence checks, prompt fingerprints, bounded sequential chunks, and interrupted-call protection.
- Test scoring with concrete synthetic cases before paid calls, including unsupported E/M, units mismatch, modifier mismatch and transport/schema failure.
- Store detailed expected/returned codes, case IDs, failure codes, tokens and latency in `docs/regression_results_2026-11-11.json`; exclude note text, raw provider output and credentials.
- After completed runs, insert summary counts into the existing `prompt_regressions` table with the actual fixture hash, prompt fingerprint and scorer identity; do not fabricate certification or modify existing rows. Verify inserts read back. Stop and report if existing recording permissions prevent this.

## Report
- Give both versions' agreement scores against gates, flag precision/recall, schema/evidence failure IDs, average input/output tokens, per-case cost at $3/M input and $15/M output, p95 latency and ten worst misses.
- Recommend activate v2, fix the prompt first, or keep v1 with a validated fallback before November 30; do not activate anything.
- Run focused scoring/reliability tests and the full automated suites. Report incomplete calls, unknown billing and skipped checks explicitly.

## Known limits
- This generator-derived set is a proxy, not the certified-coder acceptance set described in its own note.
- Provider availability and summary-write permissions are not yet verified. Paid calls are irreversible; interrupted billing must not be silently replayed.