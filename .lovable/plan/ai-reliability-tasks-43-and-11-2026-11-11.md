# AI reliability — Tasks 43 and 11

## Changes
- Use **three total transport attempts** (initial call plus two retries), matching the requested three-503 failure test. Retry only network errors, timeouts, HTTP 429 and 5xx; exponential backoff with jitter honors Retry-After. Never retry 400, 401 or 403.
- Keep transport retries separate from the existing single JSON/schema repair. Give attempts fresh bounded timeouts inside the existing worker deadline; never continue after the enclosing job deadline expires.
- Exhausted chart failures use the existing invalid-review / `ai_unavailable` coder-queue path. Log fixed codes only, never notes or provider bodies.
- Add explicit untrusted-data delimiters for the de-identified chart note and numeric narrative input, retaining the fixed anti-injection instruction, strict schema, evidence checks and disclosure guard. Narrative receives no chart text.
- Remove narrative's existing HTTP-400 retry so it obeys the requested no-400-retry rule.

## Files and tests
- Shared transport helper alongside existing backend helpers; chart-review and run-audit callers; existing AI-output helper where needed.
- Synthetic tests: injection note remains data, fabricated evidence rejected, 429 then success, three 503s reaching the existing unavailable path, 401 without retry, Retry-After and timeout/backoff behavior, unchanged single JSON repair.
- Run focused tests, affected existing tests and changed-file lint; inspect preview build outcome. No paid model calls or real patient data needed for these tests.

## Boundaries
No migrations, database writes, prompt-version edits/activation, audit math changes or publication. Real uploads remain OFF. Tests verify request construction and fallback behavior, not a guarantee that a model can never follow an injection.