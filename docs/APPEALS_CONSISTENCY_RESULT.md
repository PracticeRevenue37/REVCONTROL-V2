# Appeals workbench consistency — 2 December 2026

- CO-27: one recommendation, **Needs review**, with **Verify coverage; bill the correct payer or the patient.** Open or expired deadlines and submission proof cannot substitute for active coverage. Current evidence has no active-coverage field, so CO-27 letter generation remains unavailable.
- Estimate: **Open workbench estimate (standard)**. Both standard and learned-rate notes explicitly identify the open workbench cohort and say it may differ from the audit report’s recoverable cohort. No estimate, rows, report payload, engine math, or database record changed; the reported $1,108.19 versus $1,264 discrepancy is not represented as reconciled.
- Categories: CARC 11 **Diagnosis / coding**, CARC 4 **Modifier**, and CARC 27 **Eligibility / coverage**; shared by desktop, mobile and CSV.

## Verification
- Full Vitest: **225 files passed; 1,689 tests passed, 14 skipped, zero failed**.
- Within that suite: Az source golden **9/9**, single-source golden **3/3**, financial preservation **4/4**.
- Six synthetic browser cases: 390/1024/1440, light/dark; exact CO-27 recommendation, no Appeal/generate control on the desktop row, categories and estimate disclaimer, no page errors or horizontal overflow. All backend requests intercepted; zero hosted writes.
- Preview compilation: OK. Uploads safety switch: OFF.
- No SQL, new secret, engine change or publication.

## Remaining check
Fiza’s genuine Az Preview session: reload Appeals; check CO-27 row, the revised estimate note, CARC 11 and CARC 4. The audit’s recoverable cohort remains separate; missing credentialing/COB rows were not added. No new coverage-verification workflow was introduced.