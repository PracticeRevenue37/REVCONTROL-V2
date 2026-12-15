# Plan: LEIE first load and Tier 2 quota message

Nothing has been changed. Both fixes need SQL, delivered as run files for Fiza to review and run; nothing is applied by me.

## 1. LEIE activation

### Cause (confirmed in the live database and server log)
- The active list `ref_leie` is empty: 0 rows, and 0 rows ever inserted into it in this database. The database history starts on 11 Dec (first audit-log line 10:45 UTC, organizations created that day), so the list was not carried over; only its status row was (it still says 80,634 rows, 3 Dec).
- Both attempts (11 Dec and today 12:00-12:07 UTC) downloaded and staged all 80,691 rows correctly, then stopped at the last step. Server log: stage "activation", 80,691 of 80,691 processed, `LEIE_ACTIVATE_FAILED`.
- `leie_activate` contains `IF v_current=0 OR abs(v_rows-v_current) > v_current*0.05 THEN RAISE 'LEIE_COUNT_OUT_OF_RANGE'`. The 5% safety check (migration 0152) compares against the current list and refuses when the current list is empty. So a first load into an empty list can never succeed, however often "Download latest from OIG" is clicked.
- The worker shortens every database refusal to `LEIE_ACTIVATE_FAILED`, which is why the screen did not show the real reason.
- Effect: the exclusion check returns "OIG LEIE list not loaded yet" for every practice. SAM is fine (133,958 rows, 14 Dec).

### Fix (smallest)
Run file `docs/0196_LEIE_FIRST_LOAD_RUN.sql` (+ plain copy and journal row), changing only that one condition in `leie_activate`:
- When the active list has rows: unchanged, 5% against the current list.
- When the active list is empty: compare against the last recorded good count in `ref_datasets.row_count` (80,634), same 5% (allowed 76,603 to 84,665). If no count is recorded either, still refuse.
- Everything else (completeness check, row validity, de-duplication, atomic swap, audit line) stays byte-identical. Preflight checks the journal and the current function checksum; an undo block restores the present definition.

After Fiza runs it: click "Download latest from OIG" once (about 7 minutes), then re-run the exclusion check for the Test practices. No app code change is required.

Tests: extend `tests/sql/qa_followup_leie.sql` (empty list + recorded count within 5% activates; outside 5% refuses; empty list with no recorded count refuses; non-empty behaviour unchanged).

## 2. Tier 2 quota message

### Cause
`plan_usage_guard` runs after the new charts are inserted, so "used" already includes the 50 charts being requested. 50 > 20 raised the fixed sentence "…includes 20 Tier 2 charts a quarter, and this period's are used", although 0 were used before. The same function words the appeal-letter and scrubber messages.

### Fix
Run file `docs/0197_PLAN_LIMIT_MESSAGE_RUN.sql`, replacing only the message in `plan_usage_guard`; the limit lookup, counting periods and the `used > limit` rule are untouched, and no plan value is read or written differently.
- Allowance really used up before the request: existing sentence, unchanged.
- Request larger than what is left: "Your Complete plan includes 20 Tier 2 charts a quarter. This request needs 50 and 20 are left this quarter (0 used). Talk to us to raise the limit."
- Same wording pattern for appeal letters and scrubber claims (month). The existing Free-plan appeal sentence still matches its rule in `planLimitText`.

Tests: one case in `tests/plan-rules.test.ts` for the new sentence passing through unchanged, plus a SQL check on the disposable database (0 used / 50 needed / 20 allowed, and the fully-used case).

Note, not changed by me: the Complete allowance in the live settings now reads 100 Tier 2 charts a quarter (changed today 12:04 UTC, logged as `plan_settings_changed`), and Willow Creek now has its 50 charts.

## Order
Live journal has 195 entries (0194 is in, 0195 is not). 0196 and 0197 are written to run after 0195. Say so if you want them before 0195 and I will number the preflight accordingly.

## Checks before hand-over
Both run files applied, tested and undone on the disposable PostgreSQL copy; full offline suite and build; counts reported.

## Optional ideas (not included)
- Let the worker pass the database's own reason (`LEIE_COUNT_OUT_OF_RANGE`, `LEIE_INCOMPLETE`, `LEIE_ROW_INVALID`) to the Reference data screen instead of the generic code.
- Reference data screen: show "active rows" separately from the last recorded count, so an empty list is visible.

## Technical details
- `leie_activate(text,integer)` live definition matches migration 0157; 0196 re-creates it with `v_base := CASE WHEN v_current>0 THEN v_current ELSE (SELECT row_count FROM ref_datasets WHERE dataset='leie') END` and the guard `coalesce(v_base,0)=0 OR abs(v_rows-v_base) > v_base*0.05`.
- `plan_usage_guard()` live md5 `e6b4dbbafc24ec2498e01b11114c3ecd`; 0197 adds `added := count(new_rows for org)` and builds the message from `used - added`.
- Mirrors in `drizzle/migrations` and `supabase-source/migrations` are added only after Fiza confirms each file is applied.
