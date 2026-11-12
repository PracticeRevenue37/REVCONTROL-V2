# Appeals business-letter PDFs and authorization wording

## What will change after your go
1. **Restore business-letter layout.** Preserve CRLF/LF line breaks before PDF text sanitization. Practice name and Group NPI get separate lines; To, Re, patient/account, claim, service, procedure, diagnosis, billed amount, denied amount and denial details each get their own line. Keep blank lines between paragraphs and a separate signature block. Wrap long lines and keep the signature block together across pages. Use existing bundled Unicode fonts so punctuation is preserved.
2. **Remove misleading document-location phrases.** Use the smaller option you allowed: remove “listed below” / “referenced above” rather than adding a new Enclosures feature. Leave the existing attachment checklist unchanged. Apply a narrowly scoped presentation correction to already-saved letters at download without updating their saved text. Do not manufacture an enclosure list or claim that checklist ticks prove a document was attached.
3. **Require one authorization basis before generation.** Reuse the existing Modal and Select controls when Generate/Regenerate is clicked for an authorization appeal. No preselected factual statement:
   - **Authorization obtained before service:** user confirms they have the authorization record; include only that statement.
   - **Urgent service / retro-authorization:** user confirms urgency and an accompanying retro-authorization request; include only that statement.
   - **Neither confirmed:** use a neutral request to reconsider the authorization denial, without claiming either fact or enclosed proof.
   Cancel makes no request; Generate requires a selection. Validate the option again on the server; missing/unknown options fail before any save or AI request. These are explicit practice confirmations, not facts inferred from CARC, deadline, or claim data. The chosen wording is retained through the existing saved letter text, not a new database field.
4. **Keep authorization facts outside AI control.** Authorization letters use the selected deterministic template, regardless of the global AI wording checkbox. No AI request for that category: a prompt alone cannot guarantee that a model will not invent an authorization or urgency fact. Other categories retain their existing behavior and checks. Existing authorization letters with the ambiguous either/or wording must be regenerated with a confirmed choice before download; do not silently pick a fact for them.
5. **Keep late-letter behavior unchanged.** Preserve deadlineSafeLetter on both generation and download. The late November10 fixture has no “submitted before” sentence; current/future deadlines retain existing behavior. No changes to appeal deadlines, estimates, status or audit math.

## Current authorization wording (verbatim body)
> We are writing to appeal the denial of this service for lack of prior authorization. The enclosed records show that authorization was obtained before the date of service, or that the service was urgent and a retro-authorization request is enclosed. We ask that the claim be reprocessed with this authorization on file.

It uses the shared practice/claim header and this shared ending:
> We ask that you reprocess this claim and issue payment of {{DENIED_AMOUNT}}. This appeal is submitted before the appeal deadline of {{APPEAL_DEADLINE}}. The supporting documents listed below are enclosed.
>
> Sincerely,
>
> {{PROVIDER}}, NPI {{PROVIDER_NPI}}
> on behalf of {{PRACTICE}}

The deadline sentence is already removed for late letters. The proposed authorization choices replace the ambiguous body with exactly one confirmed basis or neutral wording; the unsupported “listed below” reference is removed.

## Cause of lost line breaks
letterPdf currently cleans text using a character filter that removes newline characters before split("\n"). That joins headers and paragraphs, including NPI and “on behalf of.” Correct the cleaning/splitting order at the shared PDF renderer, not individual sample letters.

## Scope and files
- src/lib/appeals/letters.ts: separate billed/denied fields; authorization variants/validation and narrowly scoped location-reference cleanup.
- src/backend/fns/appeals.server.ts: PDF layout/Unicode fonts, validated generation choice, deterministic authorization behavior and legacy ambiguous-letter refusal before download.
- src/components/appeals/AppealsWorkbench.tsx: shared authorization choice dialog for desktop/mobile Generate and Regenerate; preserve existing late warning, error messages and handlers.
- Existing/new adjacent tests: tests/appeals-letters.test.ts, tests/appeals-late-handler.test.ts and focused PDF/authorization tests.
- Backend AGENTS rule, roadmap and review result only for documentation.
- **Tables/migrations/RLS/grants: none.** Use existing source/save/download functions and permissions; no feature flags or settings changed. No existing practice letters are generated, saved, or replaced during testing. Real uploads freshly confirmed OFF.

## Verification and sample
- Synthetic tests for each authorization choice, missing/invalid choice, no mixed facts, no AI call for authorization, cancellation and regeneration refusal for legacy ambiguous authorization wording.
- Existing numeric/placeholder, refusal-message, authorized download/audit-log, ZIP and late-letter regressions remain.
- PDF extraction with text positions proves separate header lines, paragraph gaps, signature separation and exact synthetic amounts; long content tests pagination. Visually render and inspect every page of the generated sample.
- Synthetic browser checks at390/1024/1440 with intercepted responses only; no real letter writes or email. Clearly distinguish these from genuine authorized acceptance.
- Run full suite with the project's existing split runners; report passed/skipped/failed, and inspect preview build logs.
- Generate a synthetic sample using the actual revised letterPdf function, not a separate approximation. Save review copy under docs/reviews/2026-11-12-appeal-business-letter/ and a downloadable copy in Files; show the PDF and inspected page images after implementation, before publication.

## Boundaries and risks
No database changes, publication, email or Summit letter generation/download during this task. No audit engine/math, Review queue or held report changes. Existing ambiguous authorization PDFs will require regeneration rather than an invented replacement fact. User-confirmed statements are not independently verified authorization evidence. Genuine hosted generation/save is not tested with synthetic interception. Implementation and sample creation wait for your go.
