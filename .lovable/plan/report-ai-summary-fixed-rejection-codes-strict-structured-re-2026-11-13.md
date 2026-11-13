# Report AI summary: fixed rejection codes + strict structured reply

Code only. No database changes, no audit math change, no retry of run 82b9cfef, no publish.

## What changes for you
- When the AI's summary reply is refused, the Control Center and the run's record show *why*, as one of a few fixed codes, never the reply text:
  - `SUMMARY_TRUNCATED` — the reply was cut off at the length limit
  - `SUMMARY_EXTRA_TEXT` — prose or wrapping around the data
  - `SUMMARY_FIELDS_INVALID` — required parts missing, empty, too many, or unexpected extras
  - `SUMMARY_NO_TOOL` — the AI answered in prose instead of the structured reply
- The summary request asks for the same strict structured reply chart review already uses (one named tool, strict schema), so wrapped or prose answers cannot pass.
- Everything else stays: the number check, headline pinning, one format repair, 3 network retries, "unavailable" (never a template) on failure, the disclosure guard, the model from the active prompt.

## Technical details
- `src/lib/ai-output.ts`: add `narrativeToolRequest(model, system, user)` mirroring `chartToolRequest` (tool `submit_report_summary`, `strict: true`, `input_schema` from `narrativeOutputSchema`, tool_choice auto for claude-sonnet-5-5, forced otherwise), and `narrativeToolResult(data)` that classifies by `stop_reason === "max_tokens"` → TRUNCATED, no single named tool_use → NO_TOOL (or EXTRA_TEXT if text blocks exist), schema parse failure → FIELDS_INVALID. Codes are thrown as fixed errors; `aiFailureCode` maps them and they remain repairable (same loop that today repairs `SCHEMA_INVALID`).
- `src/backend/fns/run-audit.server.ts` (`callNarrative`): use the new request/result helpers; keep `max_tokens` 900 unless truncation is the cause (not changed blind).
- `admin-control.server.ts`: add the four codes to the fixed-code allowlist so they show instead of `OPERATION_FAILED`. Health logic unchanged (still counts as a failed narrative).
- Old `SCHEMA_INVALID` rows stay readable.
- Tests (`tests/narrative-output.test.ts`): one test per code from synthetic provider replies, plus a valid tool reply passing, plus "reply text never appears in the recorded code".
- Full suite run; build checked. One AGENTS.md rule replaced (direct AI output schemas).

## Not included
- No live AI call, no regeneration of 82b9cfef's summary, no prompt version change.
