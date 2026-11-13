# Dermatology anatomic-modifier candidates — coding-lead review only

Prepared 13 November 2026. **Not an approved code list; nothing enabled or changed in the audit engine.**

## Data and enforcement limitations

The present `ref_mpfs` schema and reference import retain `mult_proc_indicator` (multiple-procedure reduction), **not** the MPFS bilateral-surgery indicator. These are different fields. No code-level bilateral indicator values have been verified from a date-matched official MPFS release for this proposal; they are marked unverified rather than inferred.

The existing `modifiers.laterality_cpts` check accepts any one of RT, LT, 50, E1–E4, FA/F1–F9 or TA/T1–T9. It cannot validate the correct modifier family for an individual procedure. For example, adding a nail code would not prevent an eyelid modifier from satisfying that generic check. Populating it before coding-lead approval would therefore not establish correct anatomic reporting.

## Candidate review list

All rows below are **candidates only**, not universal modifier requirements. Verify the current licensed CPT descriptor, applicable payer/MAC jurisdiction and service date before accepting a row.

| CPT | Procedure family to verify | Anatomic question | MPFS bilateral indicator | Policy starting point |
|---|---|---|---|---|
| 11730 | Nail avulsion | Finger/toe modifier FA/F1–F9 or TA/T1–T9; verify exact nail and units | Unverified | CMS-hosted surgical nail articles below |
| 11732 | Additional nail avulsion | Digit identification and add-on/multiple-nail reporting; not a blanket modifier-50 inference | Unverified | Same articles; verify add-on requirements |
| 11750 | Nail/matrix excision | Applicable digit-specific identification | Unverified | Same articles |
| 11755 | Nail-unit biopsy | Verify whether this code is included in the jurisdiction's anatomic-modifier policy | Unverified | Current code-specific policy required |
| 11765 | Nail-fold procedure | Verify digit-specific requirement independently; do not inherit another 117xx rule | Unverified | Current code-specific policy required |
| 67810 | Eyelid biopsy family | E1–E4, RT/LT or bilateral reporting as supported by exact code/payer | Unverified | Current eyelid policy and CPT descriptor required |
| 67840 | Eyelid lesion procedure family | Exact eyelid and permitted modifier/units combination | Unverified | Current eyelid policy and CPT descriptor required |

Do **not** blanket-add general skin biopsy, lesion excision/destruction, Mohs, repairs, flaps or grafts merely because skin lesions can occur on both sides. Site documentation, separate-lesion/NCCI reporting and bilateral payment eligibility are separate questions.

## How to complete the MPFS comparison

1. Obtain the official CMS PFS relative-value/policy-indicator release matching the service-date year and quarterly revision. Keep the release name, effective date and data dictionary with the review.
2. Extract bilateral-surgery indicator by exact HCPCS/CPT **and modifier row** where provided; do not use `mult_proc_indicator`. Mark absent, nonpayable or nonapplicable rows explicitly.
3. Record each verified indicator alongside its source row/release; do not treat indicator 1 or 3 as proof that RT/LT is mandatory. Certain bilateral surgical reporting requires modifier 50 and one unit instead; codes already describing bilateral services require separate treatment.
4. Add the payer/MAC policy, jurisdiction, effective dates, allowed anatomic modifiers, exceptions, units and coder rationale to every proposed enforcement row.
5. Coding lead signs off the exact code-to-modifier mapping and test cases. Any future change to the locked generic engine needs Fiza's separate approval; this document is not permission to populate settings or change SQL.

## Official and contractor sources

- CMS PFS Relative Value Files (select the date-matched release and its dictionary): https://www.cms.gov/medicare/payment/fee-schedules/physician/pfs-relative-value-files
- CMS MLN SE1422, Medically Unlikely Edits and Bilateral Surgical Procedures: https://www.cms.gov/files/document/se1422-medically-unlikely-edits-mue-and-bilateral-surgical-procedures2025.pdf
- CMS bilateral indicator 3 guidance: https://www.cms.gov/research-statistics-data-and-systems/monitoring-programs/medicare-ffs-compliance-programs/recovery-audit-program/approved-rac-topics-items/0164-bilateral-indicator-3-incorrect-coding
- CMS-hosted Palmetto article A59028: https://www.cms.gov/medicare-coverage-database/view/article.aspx?articleid=59028
- CMS-hosted First Coast article A57666: https://www.cms.gov/medicare-coverage-database/view/article.aspx?articleId=57666
- CMS-hosted Novitas article A52998: https://www.cms.gov/medicare-coverage-database/view/article.aspx?articleId=52998
- CMS-hosted Palmetto A56869, Use of Laterality Modifiers: https://www.cms.gov/medicare-coverage-database/view/article.aspx?articleId=56869
- Noridian modifier 50 guidance (contractor-specific, not all-payer): https://med.noridianmedicare.com/web/jea/topics/modifiers/50

The candidate procedure families are a review queue, **not a completed extraction of each article's requirements**. Article currency, individual CPT indicators and code-level mandatory modifiers remain unverified. No live claim rows were read for this proposal.