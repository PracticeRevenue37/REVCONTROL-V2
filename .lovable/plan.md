# AI report summary repair — preview only

## Findings before changes
- Real uploads are OFF.
- The two stored transport records on 12 November finished at 16:12:05.541 and 16:12:12.328 UTC. Both returned HTTP 200 and exactly 900 output tokens, matching the request's output limit.
- The records retain usage/status only, not Claude's replies or validation paths. The exact broken field cannot be recovered from these records. Truncation is a strong hypothesis, not a proven diagnosis.
- Current preview code already requires one strict `submit_report_summary` tool result and distinguishes truncation, missing tool and invalid fields. The summary output limit remains 900 tokens.
- Current code returns `source: unavailable` after failed attempts, not a template. This conflicts with the requested template fallback. This plan explicitly restores a labelled deterministic template fallback as requested; it never labels that fallback as successful AI output.

## Proposed change
1. Increase only the report-summary output allowance to 2,000 tokens, retaining strict field validation and the existing overall timeout. Do not change chart review or its v4/v5 work.
2. Preserve the existing number validator and exact report-headline check on every accepted AI reply. Restore the existing deterministic template when either output validation or the number/headline check fails.
3. Add synthetic regression tests for the output allowance, rejection of invalid fields/truncation, number/headline failures, and correctly labelled fallback.
4. Run exactly one direct Claude dry run against an allowlisted aggregate-only projection of a TEST practice's latest report. Use the same reply parser and number/headline checks; no usage-record writes, report saves, publication, ledger writes, QA or queue jobs. Report the summary, validation result, number-check result and elapsed time. A failed call is reported without another paid retry.

## Scope and safety
- Tables added: none. Database/RLS/migration/settings changes: none. Pages changed: none.
- Application changes: summary request contract and report-summary fallback; reuse existing summary projection, template and numeric validation.
- Testing: targeted offline regression tests plus the single authorized TEST dry run. No full certification or v5 continuation.
- If the TEST report or secure direct-provider credential cannot be accessed safely, stop before the paid call and report the blocker.
- No publication. Existing stored reports remain untouched.

## Approval
Approve to implement this preview-only plan, including the explicitly requested template fallback in place of current unavailable behavior.