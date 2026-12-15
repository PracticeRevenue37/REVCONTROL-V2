# Tier 2 QA fixes: unsigned notes, double-counted dollars, modifier 51

Nothing is changed until approved. Database changes are delivered as one run file (0198) for Fiza to run; nothing is applied by me.

## What I confirmed (read-only, run ca156e39, Willow Creek Dermatology TEST, status qa_pending)

1. Unsigned notes: the active chart prompt (version 4) never mentions signatures and the AI answer format has no signature field, so nothing can flag it today. Fauxley 03/09/2026 has one finding only, "Documentation gaps noted", and none of its gap sentences is about a signature. Note: the database lists that visit as claim WC2600621, not WC201076; it is the only sampled Fauxley visit on that date.
2. Double counting: yes. Scoring adds the dollars of every accepted E/M, procedure and modifier finding, with no check for the same claim line.
   - Testvale 05/22/2026: both findings point at the same 99214 line, $120.12 each = $240.24.
   - Testani 08/12/2026: both point at the same 12031 line, $184 each = $368.
   - Effect once a coder accepts both: overcoding sample dollars, the projected overcoding range, the provider's "dollars at risk", top issues, and two errors in coding accuracy. The headline (undercoding only) is not affected. All four findings are still open, so nothing is summed yet.
3. Modifier 51: every "modifier not supported" finding is hard-wired to overcode, high, and the line's paid amount ($184 here), whatever the modifier is.
4. "Needs attention" is wider than low confidence. A visit gets the badge when any of its findings has:
   - AI confidence under 0.70 (setting tier2.min_confidence), or
   - a quoted sentence that could not be found in the note (E/M or procedure), or
   - the AI itself asked for human attention (carried on the E/M finding), or
   - the AI review failed (manual review).
   Testani shows it for low confidence (0.50, 0.55, 0.60).

## Plan

### 1. Signature rule (not AI)
- A fixed text rule runs on every note that has text, whether or not the AI review succeeds: it looks for a signature or attestation line (for example "electronically signed", "signed by", "e-signed", "authenticated by", "attested", "/s/", "Signature:").
- No such line = one finding every time: "Note not signed: no signature or attestation line found", type compliance, severity high, $0, rule recorded as deterministic.
- It counts under "Documentation risk items" after QA acceptance, never in dollars or coding accuracy.
- Scanned (OCR) notes get the finding plus "Needs attention", because a handwritten signature cannot be read from text.

### 2. Dollars count once per claim line
- When findings are created: a modifier finding on a line that already has an E/M or procedure finding keeps its text but carries $0, with a note "dollars counted on the E/M (or procedure) finding".
- When scoring: dollars are taken once per claim line (largest amount), so findings a coder adds or edits by hand cannot double count either.
- Accuracy: errors per line are capped at the checks that line has (two for modifier 25/59 lines, which are already counted as two checks; one otherwise).
- Result: Testvale $120.12, Testani $184.

### 3. Modifier 51 is information only
- An unsupported modifier 51 becomes info, low, $0, and is left out of accuracy and risk counts. Other modifiers are unchanged.

### 4. Existing run
- The rules apply to reviews made after the change. Willow Creek's current run keeps its present findings until those visits are reviewed again.

### 5. Checks
- Tests on a disposable database for each rule using the exact cases above, a test for the signature text rule, then the full test suite and build with counts.

## Technical details
- Run file `docs/0198_TIER2_FINDING_RULES_RUN.sql` (after 0197, requires 198 journal rows): replaces `create_chart_findings` (live md5 7b0e0e86…) and `score_tier2` (live md5 50019394…) built from the live text, with md5 preflight, explicit grants, journal row and a guarded undo block. No table, policy or setting change; new category text `signature_missing` (findings.category is free text).
- Worker (`src/backend/fns/chart-review.server.ts`): a pure `signatureLineFound(note)` in `src/lib`, run on the same de-identified note text; result saved as `_checks.signature_missing` on every `ai_reviews` row (valid, failed, AI off). `create_chart_findings` reads the newest row for the encounter, so the AI-failed and timeout paths also create the finding. De-identification keeps label text, so "Signed by: [REDACTED]" still matches.
- Safe in either order: without the worker change the SQL finds no flag and adds nothing; without the SQL the flag is ignored.
- Worker change reaches the live site only when the app is next published.
- Tests: `tests/sql/tier2_finding_rules.sql`, `tests/chart-signature.test.ts`; 0198 added to the journal-sync list.

## Optional ideas
- A specific fix recommendation text for unsigned notes (otherwise the general chart-review text is used).
- Treat other payment-neutral modifiers the same as 51 if you name them.
- A one-time re-review of Willow Creek's open visits so the new rules show on the current run.
