# Chart review v5 — preview-only candidate

## Scope
- Keep chart-review v4 active. Do not activate v5, publish, change database rows, or alter audit engines, calculations, RLS, reports or the ledger.
- Prepare a local v5 prompt snapshot based on the verified v4 prompt, plus a candidate-only typed documentation-flag contract. Keep v4's existing string-gap contract intact.
- No new tables or pages. Reuse the existing synthetic comparison tools and direct Anthropic processing path; no chart text through the Lovable AI gateway.

## Documentation rules
- Documented total time is sufficient for time-based E/M; never require minutes per activity.
- Do not flag missing MDM when documented total time supports time-based E/M. Preserve existing code/time thresholds and the separate-service requirement.
- Warn about patient status only when the note contradicts the billed code.
- Do not repeat coding findings as documentation flags.
- Every v5 flag has a category: missing signature, missing time, missing MDM element, missing modifier support, missing procedure detail, or other.

## Certification
- Use the same 204-case synthetic input set as v4 and its corrected v2.1 answer key, including all 133 expected procedure lines. Do not change inputs or expected answers.
- Extend the existing comparison runner minimally to retain typed candidate flags and produce every v4→v5 coding and documentation difference, flags per note, and concrete gate results.
- Add focused tests for all five documentation rules, typed-category validation and certification thresholds/no-regression checks; run them before paid certification.
- Run direct-provider synthetic calls sequentially in bounded, checkpointed chunks. Preserve unknown-billing safeguards; do not automatically replay interrupted calls.
- Gates: E/M ≥90%, procedures ≥95%, and zero cases/lines that v4 got right becoming wrong. A partial run cannot certify v5.

## Baseline limitation
V4 is confirmed active and its retained 204-case results are complete. Those results omit documentation flags, so historical v4 flags per note cannot be recovered from them. Check for another complete saved flag baseline; if absent, run a fresh v4 flag baseline on the identical inputs, clearly labelled as a rerun rather than the original output. This adds up to 204 paid v4 calls alongside 204 v5 calls; provider costs are measured, not assumed zero.

## Deliverables
Save the candidate prompt, complete result checkpoints and review report under `docs/reviews/2026-11-16-chart-review-v5/`. Report E/M and procedure percentages, v4/v5 flags per note, every changed case and each gate independently. Leave v5 inactive regardless of outcome.