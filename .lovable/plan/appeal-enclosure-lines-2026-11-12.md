# Appeal enclosure lines

## Changes
- Add an `Enclosure:` line after the practice signature only when the letter explicitly states a document is enclosed or accompanies the appeal.
- Name the document already identified in the letter: Authorization record, Retro-authorization request, Chart notes, Supporting documentation, Clearinghouse acceptance report, or Requested information. Do not assert that a conditional corrected claim is enclosed.
- Omit the line for authorization “Neither confirmed” and any letter with no enclosure statement. Do not change letter facts, amounts, authorization choices, or late-letter safeguards.
- Regenerate the two synthetic sample PDFs: on-time with Authorization record; late with no enclosure line.

## Technical scope and checks
- Update the shared practice-letter formatter and its existing tests; no page or database changes, SQL, secrets, AI calls, email, or publication.
- Add synthetic tests for each existing document statement, no-enclosure cases, signature placement, and unchanged late-letter behavior.
- Run the relevant tests and full suite, then inspect both sample PDFs.

Awaiting your **go** before editing code.