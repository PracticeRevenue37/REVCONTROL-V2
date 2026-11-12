# Practice-owned appeal PDF result — 12 November 2026

## Enclosure follow-up — 16:33 UTC request
- Shared `practiceLetter` appends `Enclosure:` below the signature only for an explicit document statement in the existing template body, before claim substitution. Covers authorization record, retro-authorization request, chart notes, supporting documentation, clearinghouse acceptance report and requested information. Conditional corrected claims are not asserted. No AI, new facts, amounts or late-behavior changes.
- Refreshed both existing samples using the actual PDF renderer: on-time 20,315 bytes with Authorization record; late 20,239 bytes without an enclosure (unchanged bytes). Both one-page PDFs rendered and visually inspected; text extraction verifies enclosure placement, absence on late sample, deadline safeguard and page counters.
- Tests: 46 focused PASS; full Vitest 1058 PASS/14 SKIP/0 FAIL plus Bun 6 PASS/5 SKIP/0 FAIL; total 1064 PASS/19 SKIP/0 FAIL. Changed-code lint clean; preview build OK. PDF inspection first attempted an unavailable Python package; existing PDF utilities completed inspection instead.
- Files changed: correspondence.ts, appeals-correspondence.test.ts, both sample outputs, root AGENTS.md, roadmap.md and this result. Generator reused unchanged. No database writes, SQL, secrets, email, publication or stored practice PDF replacements. Genuine hosted downloads were not rechecked; matching is bounded to existing explicit template statements, not an arbitrary-prose document parser.

Implemented the approved plan, repository only. No database changes, SQL, publication, email, flag writes, reload, audit run, Review queue/report action or Summit letter replacement.

## Changes
- Practice-only letterhead; no REVLENS or dark band. BAA bundled DejaVu regular/bold,10.5pt body,15pt lines,54pt margins,black on white,14pt practice heading and7pt Page X of Y footer.
- Explicit contact/address/date confirmation at single/ZIP download, transient component memory only; server validation and exact-payer/appeal-ID binding. No invented payer contacts, no schema columns, no claim-data editing. Default displayed date is UTC and requires user confirmation because the existing workbench source supplies no practice timezone.
- Structured claim/date/contact/signature envelope outside saved prose; lines/paragraph gaps, unsupported-character refusal and long-token wrapping; signature kept together across pages.
- Removed unsafe mixed authorization default. Required one confirmed authorization basis; deterministic letters for every category, existing AI checkbox unavailable. Legacy mixed authorization letters still refused. No model requests.
- Late safeguards unchanged on generation and download; letter-date edit cannot override the actual deadline check.
- Existing document-location phrases removed, no Enclosures list or checklist-as-file-manifest.

## Tests
Final full Vitest:1044PASS/14SKIP/0FAIL. Existing Bun suites:6PASS/5SKIP/0FAIL. Total1050PASS/19SKIP/0FAIL. New rules include contact bounds/control/date rejection, correct-payer ZIP addresses, no AI request, legacy-layout refusal, on-time/late, Unicode and multi-page counters/signature. One obsolete model-source assertion initially failed because Appeals no longer calls AI; updated to constrain the remaining Audit Guide caller. Changed-code lint clean.
Full-project lint:354 errors/52 warnings, including unrelated pre-existing formatting and legacy rules. Not fixed because unrelated to this approved scope. No claim of full-project lint success.
Preview build log latest16:21:27UTC buildOK; no manual build/typecheck.

Six synthetic390/1024/1440 light/dark browser flows: confirmed authorization, cancel makes no generate/download request, complete contact form enables PDF, existing identity verification retained, download event/readback passed, no page errors/horizontal overflow. All auth/backend responses intercepted with synthetic data; not genuine hosted authorization.

PDF skill QA: actual renderer made on-time20,278bytes and late20,239bytes, one US Letter page each. Rendered and inspected every page: no clipping, missing glyph, joined field, overlap, blank page or footer collision found. On-time contains11/14/2026 deadline sentence; late contains no such claim. All addresses, phones, payer and people are fictional synthetic review content. No real letter calls or storage writes. First browser download check timed out because it had not completed the existing identity dialog; corrected the test (not security code), six checks then passed.

## Files
src/lib/appeals/{letters,authorization,correspondence}.ts; src/backend/fns/appeals.server.ts; src/components/appeals/{AppealsWorkbench,CorrespondenceModal}.tsx; tests/{appeals-authorization,appeals-late-handler,appeals-correspondence,ai-model-setting}.test.ts; root/backend AGENTS; roadmap; this review folder/generator and two samples. Browser screenshots and driver kept under/tmp/browser/practice-letter.

## Remaining limits
No genuine hosted saving/download, database isolation/golden tests, inbox or published-runtime acceptance. No database needed/secrets needed. Contacts must be confirmed again per download. Authorization choices are attestations, not independent proof. Other deterministic category templates still contain clinical/submission assertions requiring practice evidence/review; disabling AI prevents new model facts, not certification of missing clinical evidence. Existing saved AI prose is retained, not rewritten at download. Unsupported historical layouts require regeneration. Full-project lint not green. Nothing published.
