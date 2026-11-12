# LEIE official-format sentinel correction

## Changes
- NPI accepts single `0` alongside existing empty/ten-zero values; stores NULL. Other non-ten-digit values remain invalid.
- DOB, REINDATE, WAIVERDATE accept `0` alongside existing blank/eight-zero values; normalize to NULL (waiver remains validation-only).
- EXCLDATE still requires a valid eight-digit date. `0`, blank and `00000000` remain rejected.
- Header, CSV quoting, 18-field requirement, NPI length, real-calendar-date checks, required names/exclusion type, business separation, staging/activation and 5% SQL guard remain unchanged.
- Typed parser errors identify CSV record number (header is record 1), one-based field and fixed reason. Quoting errors identify record/column; F0 identifies incorrect field count.
- Existing failure record now includes bounded suffix such as `LEIE_ROW_INVALID_ERROR_HTTP_200_R3_F9_DATE`, within the installed 61-character limit. Logs give the field name and reason plus validated person/business counts and total source records when CSV tokenization completed. No raw field values or row contents are logged or saved.
- CSV record numbers are not physical line numbers when quoted fields contain newlines. No new physical-line claim is made.

## Files
`src/backend/fns/refresh-reference.server.ts`, `tests/leie-validation.test.ts`, `tests/leie-diagnostics.test.ts`, backend function conventions and roadmap. Official sentinel correction retained in project memory.

## Tests
- LEIE suites: 63 passed, zero failed.
- Full Vitest: 1,010 passed, 14 skipped, zero failed.
- Remaining Bun suites: 6 passed, 5 skipped, zero failed.
- Combined: 1,016 passed, 19 skipped.
- Changed-file lint: zero errors or warnings; preview build OK.
- Synthetic CRLF records exercise single/long zeros, blank DOB, actual dates, ten-digit NPI, business exclusion and malformed quoting/columns/date/NPI/required-field refusals. Mocked start verifies failure-record suffix, exact location, counts before failure, no staging or activation after refusal.

## Boundaries
No SQL to run, database writes, reload, network source download, publication or email. No secrets needed. Real uploads read-only confirmed OFF.

Official file statistics were supplied by Fiza; no claim that its complete bytes or distinct-person total were validated in this task. Genuine published reload and skipped database/golden tests remain unverified. A later approved reload is required after publication; the current live code is unchanged.