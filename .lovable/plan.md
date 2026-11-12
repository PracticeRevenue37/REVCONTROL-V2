# Appeals placeholder and refusal-message correction

## Saved SQL proposal only
- Change the proposed placeholder expression to `\{\{[A-Z][A-Z0-9_]*\}\}`: `{{ICD10}}` remains accepted; `{{2024}}`, digit-first and underscore-first placeholders containing numbers remain rejected.
- Keep the undo function's original expression unchanged; update its notes, the proposal diff, review notes and synthetic tests.
- Do not apply SQL or edit any migration folder. No tables or policies added or changed.

## Appeals screen
- Preserve the existing screen and error display. Change the Appeals service's save-failure response to return known, fixed refusal reasons, including “Letter wording may not contain numbers”, “Letter text is not valid” and “Not allowed”.
- Keep the generic fallback for unknown errors so patient data and internal details cannot reach the screen.

## Technical scope and checks
- Update `docs/reviews/2026-11-12-appeals-placeholder/`, `tests/appeals-placeholder-proposal.test.ts`, and `src/backend/fns/appeals.server.ts`; extend existing synthetic handler tests.
- Verify accepted/rejected placeholder examples, unchanged undo function and safe refusal propagation through the existing screen error handling.
- Run relevant offline tests and inspect preview compilation; no database execution or retry of blocked local database setup, no real letter generation/save, no email or publication.

Await Fiza's go before editing the proposal or application code. The letter-saving issue remains until SQL is separately approved and applied.