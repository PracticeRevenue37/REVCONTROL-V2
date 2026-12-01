REVCONTROL - SYNTHETIC TEST RUN (Sonoran Test Family Practice / Az Family Health)
================================================================================
ALL DATA IS SYNTHETIC. No real patients. Expected results match Claims_Master_Expected_Results.xlsx.

FILES TO UPLOAD (only these 3)
1. Synthetic_PreRun_Ready_v2.zip        - 12 x 837P, 82 x 835, A/R aging ($43,357.90), denial report
   (Do NOT use the older Synthetic_PreRun_Ready.zip - its A/R file totals $46,011.90.)
2. Sonoran_fee_schedule.xlsx            - payer fee schedules (107 rate rows)
3. Rejections_Report_ABC_masked.xlsx    - rejection report (69 rows, patient names masked)

BEFORE YOU START
- Run this only after the latest RevControl version is published (rejection report and
  report fixes are live only after Publish).
- Best: use a NEW Test organization so old uploads do not mix in. Admin must mark it
  "Test organization" before uploading.
- Practice profile for the new org:
    Sonoran Test Family Practice LLC, Mesa AZ, Family medicine (207Q00000X)
    Group NPI 1290554124, Tax ID 99-0000123
    Providers: Alex Testdoc (NPI 1403135647), Jordan Sample (NPI 1198990131),
               Riley Demo (NPI 1653213359)
- Answer the workflow questionnaire (16 questions) so the front-end section is scored.
- If you reuse Az Family Health instead: do NOT upload these files again (they are already
  there); just run a new audit. Its "94 files don't match practice NPI" warning is expected.

UPLOAD STEPS (wait until each file shows Ready before the next)
1. Synthetic_PreRun_Ready_v2.zip      -> Report type: Detect automatically
                                         Expect: 96 files added, 0 skipped
2. Sonoran_fee_schedule.xlsx          -> Report type: Fee schedule      Expect: 107 rows
3. Rejections_Report_ABC_masked.xlsx  -> Report type: Rejection report  Expect: 69 rows
4. Click "Run a new audit". Open the report from the audit run row (not the
   "View sample report" button).

DO NOT UPLOAD
- Any other A/R file (the correct A/R is already inside the ZIP)
- Blank templates
- The same file twice ("This file is already uploaded" / 409)

EXPECTED RESULTS IN THE REPORT
Data reviewed
- Unique claims: 1,147  (1,251 submissions incl. 58 resubmissions + 46 corrected claims)
- Service lines: 2,022
- Billed: $252,315.00
- Insurance paid: $102,189.95
- Denied claims: 139  (110 fully denied + 29 with a denied line)
- Rejected claims: 69

A/R as of 2026-11-30
- Total $43,357.90  (insurance $34,535.00 + patient $8,822.90)
- 0-30 $15,442.35 | 31-60 $6,370.40 | 61-90 $2,258.63 | 91-120 $1,985.00 | 120+ $17,301.52
- Over 90 days: 44.48%

Underpayments
- $0 (every paid line matches the fee schedule)

Denial reasons (lines)
- CO-16 missing info 75 | CO-27 eligibility 31 | CO-50 medical necessity 15
- CO-11 diagnosis/procedure 12 | CO-B7 provider enrollment 9

Rejections
- 69 rejected | 11 open (all over 48 hours) | 58 fixed | 53 fixed after more than 48 hours
- Average days to fix: 5.78 | Rejection rate: 6.02% (69 of 1,147)

No payer response
- 34 claims / $7,290 (Medicare 8, Mercy Care 7, Aetna 5, BCBS AZ 5, UHC 4, Humana 3, Cigna 2)
- 11 rejected-open claims shown separately

EXPECTED WARNINGS (not errors)
- Duplicate claim line: 4
- Specialty rules: no rules pack for Family medicine yet
- NPPES / PECOS: Not checked (test)
- Patient A/R: Not enough data (no separate patient A/R file in this set)

If any number differs, send a screenshot of that section plus the report PDF (Ctrl+P -> Save as PDF).
