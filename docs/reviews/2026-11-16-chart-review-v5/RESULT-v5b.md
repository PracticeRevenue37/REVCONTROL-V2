# Chart review v5b rerun — 17 Nov 2026 (preview only, v4 stays active)

v5 plus rule 6 (17000/17003/17004 lesion counting). All 204 cases / 133 procedure lines rerun; v4 baseline reused from v4-baseline.json (not rerun). Zero failures.

| | v4 (saved) | v5b | Gate |
|---|---|---|---|
| E/M | 203/204 (99.5%) | 204/204 (100%) | >=90% PASS |
| Procedures | 129/133 (97.0%) | 132/133 (99.2%) | >=95% PASS |
| Flags per note | 4.50 | 0.30 | — |
| No regression | | CLM501216 procedure 2 | FAIL |

CLM500429 fixed (17003 units 0, matches key). New regression CLM501216 line 3: v5b gave the correct units (0) and a missing-procedure-detail flag, but returned supported code "none" instead of "17003"; the scorer requires the code to match.
Improvements over v4: CLM500222, CLM500261, CLM500378, CLM500600 (17003 units now 0), CLM500359 (E/M).
Flags: missing signature 43, missing procedure detail 17, other 1.
