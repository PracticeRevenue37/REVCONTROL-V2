# Approved canonical BAA correction — 12 November 2026

## Completed, inactive
Fiza cancelled the Terms/Privacy/report-disclaimer/overcoding replacement: none changed; chart_review v4 untouched. Approved inactive BAA module: src/data/baa/2026-11-10.ts. Current active signing/version and historical PDF renderer remain unchanged pending coordinated migration/screen rollout. SQL proposal/undo unchanged and unapplied; backup line still required. No names added/changed.

## Every difference from approved PDF legal text
Only FOUR characters removed:
- Section 6.3: `[Five Thousand Dollars ($5,000)]` -> `Five Thousand Dollars ($5,000)`.
- Section 6.4: `[Twenty-Five Thousand Dollars ($25,000)]` -> `Twenty-Five Thousand Dollars ($25,000)`.
No other word, punctuation, number or name changed in sections 1–9 or signature-table cells. Full diff: pdf-to-approved.diff.

Serialization-only differences: title is represented once, PDF byline `Nov 10, 2026 · @Touseef` is not legal text and is not retained as a byline; the approved document date is separately November 10, 2026. Repeated running headers, page numbers, PDF font/layout and physical page breaks are omitted. Legal prose retains saved transcription LF wraps. Section boundaries use blank lines; signature columns use TABs, with the Business Associate entity wrapping flattened inside its one cell and `(Client)` labels flattened in their respective row labels. Source columns/cell values remain identical. No name appears in canonical text that was not in the PDF.

Independent pypdf extraction across ALL EIGHT pages exactly matched saved sections 1–9 prose after whitespace normalization before the bracket removals; signature table checked cell-by-cell against pdftotext -layout and rendered original page 8. Original page 5 visually confirmed both bracket pairs; page 8 confirmed company, signatory, email, date and placeholders. No extraction discrepancy in legal prose; table extraction reading-order differences are layout only.

## Every difference between CURRENT APP and PDF
The current app is NOT the approved version: it still has a generic 2026-09 draft. Complete, unabridged line diff: current-app-to-approved.diff (includes every deleted old sentence and every added approved sentence; no omitted hunks).
- Title/version: old “Business Associate Agreement (version 2026-09)” versus exact approved PDF title and November 10, 2026 date.
- Old “Draft notice” and its entire test-only explanation are absent from approved PDF.
- All 11 short old sections differ from the nine approved sections. None is claimed verbatim equivalent. The full diff enumerates every sentence.
- Approved PDF provides named corporation/address/Tool and complete recitals absent from generic app parties.
- Complete approved definitions; permitted uses; business-associate obligations; covered-entity obligations; analysis-output/liability/indemnification; termination; general provisions; advance execution and signature-table cells replace generic summaries.
- Approved liability clauses are not present in the old BAA, including final $5,000/$25,000 figures. Do not confuse them with Terms liability wording, which remains untouched.
- Approved nine-cell signature table/advance UControl signature does not exist in old BAA text. Old signing UI fields are not themselves canonical agreement text.
Current app differences were documented, NOT patched live, to preserve the previously approved paired schema/screen rollout.

## Hashes
Canonical TEXT UTF-8 SHA-256:
91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0

Original PDF bytes SHA-256 (unchanged):
5a92c0bc7d5d33e024a3bd9fe06e82f0d284837473497f901a09d441550266f0

Canonical text bytes saved in 2026-11-10.canonical.txt. Exact serialization: TITLE + LF LF + November 10, 2026 + LF LF + each heading LF original prose; LF LF between sections; LF LF then TAB Business Associate TAB Covered Entity LF; nine TAB-separated rows, LF separators and final LF. Hash is for unsigned canonical text with placeholders, NOT signed filled PDF bytes. Future signed PDF gets separate pdf_sha256.

## Files / tests / scope
Added src/data/baa/2026-11-10.ts, local AGENTS.md, tests/baa-canonical.test.ts, canonical text, complete two diffs and this report. Updated BAA review plan/comparison and roadmap only. Original PDF, source transcription, old src/data/baa.ts, active BAA_VERSION, legal policies, report text, v4, SQL/undo not changed.

Vitest 924 passed/14 skipped; Bun 6 passed/5 skipped; Python 6 passed: **936 passed, 19 skipped, zero failed**. Five canonical checks cover full source integrity, hash and exact $5,000/$25,000 rules and all nine cells. Preview build OK. Generation script initially matched numbered subclauses as top headings and stopped before creating files; corrected to exact nine section headings, then independent comparison and full suite passed.

No database changes, signing, audit/reload, email, provider calls, acceptance changes or publication. Real uploads remain OFF (checked before task). Synthetic DB golden tests remain skipped; no actual signed-PDF/new-screen/SQL acceptance check because rollout not implemented/applied. No generated PDF delivered; original PDF visually checked. No secrets needed. Future function/hash binding must use this canonical hash; migration still waits for backup line. Do not publish this prepared text as an active signing screen separately from its schema/handler.
