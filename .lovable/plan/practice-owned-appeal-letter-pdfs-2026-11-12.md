# Practice-owned appeal letter PDFs

## Scope after your go
Code only. No database schema/data changes, SQL, publication, email, flags, audit reruns, Review queue changes or replacement of Summit letters. Real uploads freshly confirmed OFF. Reuse existing Appeals source/save/download permissions and logging.

## 1. Print-friendly practice letter design
- Use the new BAA PDF's existing bundled DejaVu Sans regular/bold fonts, US Letter pages,54-point margins,10.5-point body,15-point line spacing and6-point paragraph gaps. Black text on white throughout; no cream panel, dark header band, REVLENS logo or REVLENS title/footer.
- Practice letterhead: practice name in bold, practice mailing address, phone and Group NPI on separate lines. Normal size, not a marketing header.
- Follow with letter date and payer mailing-address block, then a bold “Re: Request for reconsideration” heading. Patient, account, claim number, date of service, procedure/modifiers/units, diagnosis, billed, denied and denial reason each occupy a separate labeled line.
- Preserve blank lines between paragraphs. Signature: name, NPI and “on behalf of [practice]” on separate lines; keep together across page breaks.
- Add only “Page X of Y” in the small footer on every page. Wrap long address/detail lines and long words without clipping. Reject unsupported font characters rather than silently dropping them; preserve §, en dash and em dash.
- Build the structured letterhead, details and signature outside AI wording so AI cannot flatten, omit or alter them. Existing saved letter prose is not overwritten during download.

## 2. Address/phone/date source: code-only, no invented details
The current appeal source provides practice name/NPI and payer name but no practice phone or payer mailing address. Organizations has no address/phone columns; practice locations has address fields but no phone. Do not assume the first practice location is the letter's sender or guess a payer address.

Reuse the download dialog pattern to collect practice address, phone, payer address and letter date before making a PDF:
- Prefill authoritative values only when the existing authorized source supplies them; otherwise start blank. Existing practice name/NPI/patient/claim/amounts come from the authorized claim source and are not editable through this dialog.
- Require confirmed practice address/phone and payer address for this full-letter layout; cancellation makes no download request. Date defaults to today's practice-local date when its configured timezone is accessible, otherwise clearly displayed current date for user confirmation. It is a letter date, not a submission-date or timely-filing claim.
- Validate bounded multiline address, phone and ISO date on the server; treat as explicit practice-provided correspondence details, never claim evidence. They go only to the requested PDF, never AI, persistent browser storage or raw logs. No new database fields or saved contact records.
- For a ZIP, collect practice sender details once and payer addresses per distinct payer; bind entries to selected appeal IDs and server-verified payer identities. Do not apply one payer's address to a different payer. Keep100-letter cap and existing step-up/audit checks.
- Do not add these correspondence values to saved placeholder wording or the existing database number rule; render as a separate validated PDF envelope.

## 3. Documents
Keep the smaller previously approved option: remove “listed below” / “referenced above” phrases. Do not add an Enclosures list or imply the existing checklist is an attached-file manifest. Keep the existing checklist unchanged. Explicit authorization confirmations below cover only their selected supporting document statements.

## 4. Authorization template and choice
The shared legacy template currently contains this unsafe body:
> We are writing to appeal the denial of this service for lack of prior authorization. The enclosed records show that authorization was obtained before the date of service, or that the service was urgent and a retro-authorization request is enclosed. We ask that the claim be reprocessed with this authorization on file.

The previous approved code already replaces that body during generation using the practice's required, unselected choice. Retain that flow and remove the unsafe legacy body from the default template so it cannot be used accidentally.

Common opening:
> We are writing to appeal the denial of this service for lack of prior authorization.

Choose exactly one before Generate/Regenerate:
- **Authorization obtained before service:**
  > The practice confirms that authorization was obtained before the date of service and that the authorization record accompanies this appeal. We ask that the claim be reprocessed with that authorization on file.
- **Urgent service / retro-authorization:**
  > The practice confirms that the service was urgent and that a retro-authorization request accompanies this appeal. We ask that the payer review the request and reconsider the denial.
- **Neither confirmed:**
  > We request reconsideration of the authorization denial. Please advise what authorization information is required to review this claim.

The dialog explains the evidence required; no default factual choice. Server rejects missing/unknown options before generation/save. Authorization letters remain deterministic with no AI call, even if the global AI checkbox is checked. Old saved mixed-claim letters still require regeneration, not an invented choice at download.

To meet “AI must never add facts” across these payer letters, keep all payer-letter generation deterministic for this change; retain no model-written clinical, submission, authorization or urgency assertions. Explain the unavailable AI wording control in the existing control's status rather than making an apparent successful AI call. Existing other-category templates are retained, not newly certified against evidence the system lacks; practice review of those factual assertions is still necessary. No raw claim/patient/contact data is sent to AI.

## 5. Late-letter safeguard
Keep the existing deadlineSafeLetter rule on generation and download, including saved letters. A late letter never includes “submitted before the appeal deadline.” Current/future deadline behavior remains unchanged. The editable letter date does not bypass this deadline check. No estimate, status, date-calculation or engine-math changes.

## Files and technical details
- src/lib/appeals/letters.ts and authorization.ts: safe deterministic templates, structured envelope formatting and existing late rule.
- src/backend/fns/appeals.server.ts: BAA-matched font/spacing/footer layout, validated correspondence envelope, existing authorized source/download/ZIP/logging and no AI wording calls.
- src/components/appeals/AppealsWorkbench.tsx: correspondence details dialog for single/ZIP downloads; retain authorization choice and existing controls/errors.
- Adjacent Appeals tests; backend AGENTS rule/roadmap and docs/reviews/2026-11-12-practice-appeal-design for review results.
- No content route changes; existing route metadata unchanged. No new dependencies, secrets, tables, migrations or grants.

## Acceptance and samples after your go
- Synthetic tests: correspondence validation/cancel, payer-address isolation in ZIP, no AI request, all three authorization choices, legacy refusal, numeric claim verification, missing contact data, unsupported glyphs, preserved §/dashes, page counters, long names/addresses and multi-page signature placement.
- Fixed-clock on-time and late tests ensure only the late sample lacks the deadline sentence; dates and amounts come from synthetic fixture, not guesses.
- Synthetic browser flow at390/1024/1440 in light/dark using intercepted responses only. Verify details entry, cancellation, generation and download result without writing real letters or mail.
- Full existing split test suite, lint and preview build-log check. No live database test copy or production letter invocation; genuine hosted acceptance stays explicitly unverified.
- Make two versioned PDFs with fictional practice/payer addresses and phone using the actual renderer: one on time, one late. Save review copies in docs and downloadable copies in Files. Render and visually inspect EVERY page, fix any overlap/clipping/blank page or missing glyph, then show both PDFs and inspected previews before anything is published.

## Review boundaries
This is the plan only; no application code or PDFs changed/generated yet. User-provided correspondence details are not permanently saved, so later downloads require confirmation again. Authorization facts are practice attestations, not independent verification. Existing non-authorization template assertions require practice evidence/review; deterministic wording prevents AI invention but cannot prove missing clinical facts. No publication will be performed.
