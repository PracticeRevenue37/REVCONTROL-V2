# Download templates in the Upload center

## What the client sees
- Each checklist item that has a spreadsheet format (Charge detail, Payment detail, A/R aging by payer, Denials, Payer fee schedule, Staff roster) gets a "Download template" button with two choices: CSV or Excel.
- One "Download all templates (ZIP)" button at the top of the checklist (all six, both formats).
- Next to the 835 and 837P items: "If your PM system or clearinghouse can't export 835/837P files, use the spreadsheet template instead."
- Each file has the exact columns from the request, plus 2 fake rows whose first cell reads "EXAMPLE - delete this row" (fake names like "Example Payer", NPI 1234567893 test check digit, claim EX-0001).
- The Excel file has a second "Instructions" sheet: required vs optional columns, dates YYYY-MM-DD, amounts as plain numbers, no formulas or merged cells, and "Do not add patient names, DOB or member IDs."

## Behaviour on upload
- A filled template is recognised automatically with no "Match columns" step.
- Example rows are skipped and never stored.
- `patient_account` is kept only as the existing hashed key, same as today.
- Nothing about the audit checks, audit math, BAA, upload safeguards or the real-upload switch changes. Uploads stay OFF.

## Technical details
- New shared module `src/lib/upload-templates.ts`: one list of columns per template, each column naming its parser field key and required flag. The parser alias tables in `src/backend/fns/parse-file.server.ts` import the template header names as aliases, so templates and parser cannot drift (a test fails if a template column has no parser field).
- Parser changes (aliases only): add canonical snake_case headers (e.g. `cpt_hcpcs`, `billed_amount`, `0_30_days`, `contracted_allowed`, `hire_date`, `status`, `adjustment_amount`, `claim_created_date`); unknown informational columns (`hire_date`, `status`, `claim_created_date` if not stored) are accepted and ignored rather than forcing mapping. Add an example-row skip: any row whose first non-empty cell starts with "EXAMPLE - delete this row".
- Template-to-type mapping: Charge detail → `charge_detail`; Payment detail → `remit_detail`; A/R aging → `ar_aging`; Denials → `denial_report`; Fee schedule → `fee_schedule`; Staff roster → `staff_roster`.
- Files are built in the browser: CSV via Blob, Excel via the already-installed SheetJS, ZIP via the already-installed JSZip if present, otherwise SheetJS-only with a small zip dependency check first (no new package unless JSZip is missing; I will say so).
- Tests (`tests/upload-templates.test.ts`): for each template and both formats, generate the file, replace example markers with synthetic values, run it through the parser's detection and row conversion, and assert detected type, zero missing required fields, no mapping needed, and that unmodified example rows are skipped.
- SQL: none expected. The six types already exist in the checklist and register functions. If anything turns out to need SQL, I will show it before applying.
- Publish: needed for clients to see the buttons and for the live parser to recognise templates and skip example rows.

## Open point
- The Staff roster template drops the parser's current optional DOB column, as the request asks. The existing roster upload still accepts DOB from other files.
