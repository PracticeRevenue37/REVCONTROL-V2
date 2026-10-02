// Fictional practice and data for the public sample report (PRD 12.1). Generated from the synthetic test dataset.
import type { ReportPayload } from "@/types";

export const SAMPLE_REPORT = {
 "kpis": [
  {
   "key": "denial_rate",
   "unit": "%",
   "label": "Highest payer denial rate",
   "value": 13.73,
   "status": "poor",
   "benchmark": "under 5%"
  },
  {
   "key": "days_in_ar",
   "unit": "days",
   "label": "Days in A/R",
   "value": 45.7,
   "status": "fair",
   "benchmark": "under 35 days"
  },
  {
   "key": "net_collection_rate",
   "unit": "%",
   "label": "Net collection rate",
   "value": 78.94,
   "status": "poor",
   "benchmark": "96% or higher"
  },
  {
   "key": "ar_over_90",
   "unit": "%",
   "label": "A/R over 90 days",
   "value": 21.21,
   "status": "fair",
   "benchmark": "under 15%"
  }
 ],
 "meta": {
  "tier": 1,
  "run_id": "sample",
  "practice": "Maple Grove Dermatology (fictional)",
  "specialty": "Dermatology",
  "period_end": "2026-09-15",
  "data_warning": null,
  "generated_at": "2026-09-20T12:00:00Z",
  "period_start": "2025-10-01",
  "ref_versions": {
   "mpfs": "SAMPLE-TEST",
   "icd10": "SAMPLE-TEST",
   "ncci_mue": "SAMPLE-TEST",
   "ncci_ptp": "SAMPLE-TEST",
   "em_benchmarks": "SAMPLE-TEST"
  },
  "baseline_run_id": null
 },
 "checks": [
  {
   "engine": "ar",
   "status": "done",
   "message": null
  },
  {
   "engine": "denials",
   "status": "done",
   "message": null
  },
  {
   "engine": "em_distribution",
   "status": "done",
   "message": null
  },
  {
   "engine": "enrollment",
   "status": "done",
   "message": null
  },
  {
   "engine": "exclusion",
   "status": "skipped",
   "message": "OIG LEIE list not loaded yet (Admin > Reference data > Refresh LEIE)."
  },
  {
   "engine": "hygiene",
   "status": "done",
   "message": null
  },
  {
   "engine": "icd10",
   "status": "done",
   "message": null
  },
  {
   "engine": "modifiers",
   "status": "done",
   "message": null
  },
  {
   "engine": "ncci",
   "status": "done",
   "message": null
  },
  {
   "engine": "specialty",
   "status": "done",
   "message": null
  },
  {
   "engine": "underpayment",
   "status": "done",
   "message": null
  },
  {
   "engine": "workflow",
   "status": "done",
   "message": null
  }
 ],
 "coding": {
  "em": [
   {
    "lines": 552,
    "status": "assessed",
    "provider": "Dr. Maya Patel",
    "share_pct": {
     "99212": 4.35,
     "99213": 24.64,
     "99214": 46.56,
     "99215": 24.46
    },
    "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
    "patient_type": "established",
    "benchmark_pct": {
     "99212": 12,
     "99213": 48,
     "99214": 34,
     "99215": 6
    },
    "share_top2_pct": 71.01,
    "benchmark_top2_pct": 40
   },
   {
    "lines": 539,
    "status": "assessed",
    "provider": "Dr. Owen Brooks",
    "share_pct": {
     "99212": 32.84,
     "99213": 53.62,
     "99214": 10.76,
     "99215": 2.78
    },
    "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
    "patient_type": "established",
    "benchmark_pct": {
     "99212": 12,
     "99213": 48,
     "99214": 34,
     "99215": 6
    },
    "share_top2_pct": 13.54,
    "benchmark_top2_pct": 40
   },
   {
    "lines": 87,
    "status": "assessed",
    "provider": "Dr. Maya Patel",
    "share_pct": {
     "99202": 5.75,
     "99203": 20.69,
     "99204": 43.68,
     "99205": 29.89
    },
    "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
    "patient_type": "new",
    "benchmark_pct": {
     "99202": 22,
     "99203": 52,
     "99204": 22,
     "99205": 4
    },
    "share_top2_pct": 73.56,
    "benchmark_top2_pct": 26
   },
   {
    "lines": 96,
    "status": "assessed",
    "provider": "Dr. Owen Brooks",
    "share_pct": {
     "99202": 34.38,
     "99203": 50,
     "99204": 14.58,
     "99205": 1.04
    },
    "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
    "patient_type": "new",
    "benchmark_pct": {
     "99202": 22,
     "99203": 52,
     "99204": 22,
     "99205": 4
    },
    "share_top2_pct": 15.63,
    "benchmark_top2_pct": 26
   }
  ],
  "note": "Screening flags only, not coding errors. Benchmarks marked SAMPLE-TEST are placeholders.",
  "mod25": [
   {
    "with_25": 133,
    "provider": "Dr. Owen Brooks",
    "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
    "mod25_rate_pct": 61.86,
    "em_with_minor_procedure": 215
   },
   {
    "with_25": 200,
    "provider": "Dr. Maya Patel",
    "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
    "mod25_rate_pct": 96.62,
    "em_with_minor_procedure": 207
   }
  ],
  "mod59": [],
  "mod25_practice_pct": 78.91,
  "global_period_lines": 11,
  "mod25_threshold_pct": 80
 },
 "denials": {
  "trend": [
   {
    "month": "2025-10",
    "denied_usd": 5520,
    "denied_lines": 23
   },
   {
    "month": "2025-11",
    "denied_usd": 3990,
    "denied_lines": 16
   },
   {
    "month": "2025-12",
    "denied_usd": 5772.5,
    "denied_lines": 20
   },
   {
    "month": "2026-01",
    "denied_usd": 3767.5,
    "denied_lines": 13
   },
   {
    "month": "2026-02",
    "denied_usd": 2525,
    "denied_lines": 12
   },
   {
    "month": "2026-03",
    "denied_usd": 2460,
    "denied_lines": 9
   },
   {
    "month": "2026-04",
    "denied_usd": 5817.5,
    "denied_lines": 21
   },
   {
    "month": "2026-05",
    "denied_usd": 4550,
    "denied_lines": 17
   },
   {
    "month": "2026-06",
    "denied_usd": 5200,
    "denied_lines": 21
   },
   {
    "month": "2026-07",
    "denied_usd": 3307.5,
    "denied_lines": 14
   },
   {
    "month": "2026-08",
    "denied_usd": 4455,
    "denied_lines": 20
   },
   {
    "month": "2026-09",
    "denied_usd": 3162.5,
    "denied_lines": 12
   }
  ],
  "status": "ok",
  "by_payer": [
   {
    "lines": 852,
    "payer": "Blue Cross",
    "billed_usd": 225675,
    "denied_usd": 30410,
    "denied_lines": 117,
    "denial_rate_lines_pct": 13.73,
    "denial_rate_dollars_pct": 13.48
   },
   {
    "lines": 1061,
    "payer": "Medicare",
    "billed_usd": 280980,
    "denied_usd": 20117.5,
    "denied_lines": 81,
    "denial_rate_lines_pct": 7.63,
    "denial_rate_dollars_pct": 7.16
   }
  ],
  "top_reasons": [
   {
    "lines": 54,
    "category": "eligibility",
    "billed_usd": 15090,
    "expected_usd": 6406.38
   },
   {
    "lines": 61,
    "category": "coding_bundling",
    "billed_usd": 13772.5,
    "expected_usd": 5705.66
   },
   {
    "lines": 35,
    "category": "prior_auth",
    "billed_usd": 9745,
    "expected_usd": 4130.95
   },
   {
    "lines": 21,
    "category": "medical_necessity",
    "billed_usd": 5587.5,
    "expected_usd": 2357.49
   },
   {
    "lines": 19,
    "category": "missing_info",
    "billed_usd": 4097.5,
    "expected_usd": 1733.3
   },
   {
    "lines": 6,
    "category": "duplicate",
    "billed_usd": 1642.5,
    "expected_usd": 691.92
   },
   {
    "lines": 2,
    "category": "timely_filing",
    "billed_usd": 592.5,
    "expected_usd": 260.7
   }
  ],
  "recoverable_usd": 3201.65,
  "timely_filing_lines": 2,
  "preventable_share_pct": 100
 },
 "bundling": {
  "status": "ok",
  "findings": [
   {
    "title": "11102 billed over its unit limit on 8 encounters",
    "severity": "medium",
    "dollar_impact": 0
   },
   {
    "title": "Dr. Maya Patel: 5 code pairs billed without the needed modifier",
    "severity": "medium",
    "dollar_impact": 237.88
   },
   {
    "title": "Dr. Owen Brooks: 68 code pairs billed without the needed modifier",
    "severity": "medium",
    "dollar_impact": 4253.67
   }
  ],
  "mue_encounters": 8,
  "bundling_avoidable_usd": 4491.54,
  "ptp_pairs_without_modifier": 73
 },
 "findings": [
  {
   "id": "f-75130575",
   "fix": "Request a documentation audit (Tier 2) to confirm E/M levels.",
   "title": "Dr. Owen Brooks may be undercoding established-patient E/M visits (screening)",
   "detail": "13.54% of established-patient visits are 99214/99215 vs a 40.00% benchmark. About 143 visits would need to move up one level to reach it. Screening estimate, not a coding error.",
   "engine": "em_distribution",
   "status": "open",
   "category": "em_low",
   "priority": 75,
   "provider": "Dr. Owen Brooks",
   "severity": "medium",
   "direction": "undercode",
   "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
   "dollar_impact": 6069.53
  },
  {
   "id": "f-18801518",
   "fix": "Work denials within 7 days and appeal the recoverable ones.",
   "title": "Denied claims you can still appeal",
   "detail": "Denials still inside the appeal window. Estimate = expected payment x 50% historical overturn rate.",
   "engine": "denials",
   "status": "open",
   "category": "recoverable",
   "priority": 75,
   "provider": null,
   "severity": "high",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 3201.65
  },
  {
   "id": "f-90729611",
   "fix": "Add modifier 25 only when a separate E/M is documented; scrub pairs before billing.",
   "title": "Dr. Owen Brooks: 68 code pairs billed without the needed modifier",
   "detail": "E/M or procedure bundled by an NCCI edit and billed without modifier 25/59/X. 48 of these lines were denied. Commercial claims checked as an industry-standard rule.",
   "engine": "ncci",
   "status": "open",
   "category": "ptp_missing_modifier",
   "priority": 71,
   "provider": "Dr. Owen Brooks",
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
   "dollar_impact": 4253.67
  },
  {
   "id": "f-71512171",
   "fix": "Run real-time eligibility checks before every visit.",
   "title": "Preventable eligibility denials",
   "detail": "54 lines denied for eligibility. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "eligibility",
   "priority": 67,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 3340.47
  },
  {
   "id": "f-49721633",
   "fix": "Set weekly A/R follow-up on balances over 60 days.",
   "title": "Old A/R at risk (over 120 days)",
   "detail": "Estimate: $9000.00 over 120 days x 30% assumed collectable.",
   "engine": "ar",
   "status": "open",
   "category": "aged_ar",
   "priority": 58,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 2700
  },
  {
   "id": "f-51786087",
   "fix": "Track prior authorizations in a log with expiry dates.",
   "title": "Preventable prior auth denials",
   "detail": "35 lines denied for prior auth. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "prior_auth",
   "priority": 54,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 2154
  },
  {
   "id": "f-20911564",
   "fix": "Check diagnosis-to-procedure coverage (LCD) before billing.",
   "title": "Preventable medical necessity denials",
   "detail": "21 lines denied for medical necessity. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "medical_necessity",
   "priority": 50,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 1229.26
  },
  {
   "id": "f-62255905",
   "fix": "Add claim scrubber rules for required fields before submission.",
   "title": "Preventable missing info denials",
   "detail": "19 lines denied for missing info. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "missing_info",
   "priority": 46,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 903.79
  },
  {
   "id": "f-71474746",
   "fix": "Submit claims within 5 days of the visit; monitor filing deadlines.",
   "title": "2 timely filing denials",
   "detail": "Claims denied because they were filed too late. These cannot be recovered.",
   "engine": "denials",
   "status": "open",
   "category": "timely_filing",
   "priority": 46,
   "provider": null,
   "severity": "high",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 271.87
  },
  {
   "id": "f-89818979",
   "fix": "Send the underpaid-line list to the payer for reprocessing.",
   "title": "Blue Cross underpaid 99214 on 87 lines",
   "detail": "Paid $612.48 less than the contract/fee schedule in the audit period (annualized in the dollar figure). Add these to an appeal list.",
   "engine": "underpayment",
   "status": "open",
   "category": "underpaid_cpt",
   "priority": 42,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 638.73
  },
  {
   "id": "f-42693030",
   "fix": "Block resubmission of already-billed lines in the PM system.",
   "title": "Preventable duplicate denials",
   "detail": "6 lines denied for duplicate. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "duplicate",
   "priority": 38,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 360.79
  },
  {
   "id": "f-69037658",
   "fix": "Tighten front-desk eligibility and prior-auth steps (see questionnaire answers).",
   "title": "Front-end workflow risk score is 58 out of 100",
   "detail": "Based on your questionnaire answers. Eligibility and prior-auth denials: 49.2% of denied dollars.",
   "engine": "workflow",
   "status": "open",
   "category": "risk_score",
   "priority": 38,
   "provider": null,
   "severity": "high",
   "direction": "info",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-84216305",
   "fix": "Work denials within 7 days and appeal the recoverable ones.",
   "title": "Blue Cross denial rate is 13.73%",
   "detail": "117 of 852 lines were denied (13.48% of billed dollars). Target: under 5%.",
   "engine": "denials",
   "status": "open",
   "category": "denial_rate",
   "priority": 38,
   "provider": null,
   "severity": "high",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-76740112",
   "fix": "Fix charge-entry workflow and add duplicate checks.",
   "title": "6 duplicate lines billed",
   "detail": "Same patient, provider, code, date and modifiers on two claims, without modifier 76 or 77.",
   "engine": "hygiene",
   "status": "open",
   "category": "duplicate_lines",
   "priority": 38,
   "provider": null,
   "severity": "high",
   "direction": "compliance",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-14162245",
   "fix": "Code to the highest specificity and link a diagnosis to every line.",
   "title": "10 lines billed with no diagnosis",
   "detail": "Every service line needs a linked diagnosis code.",
   "engine": "icd10",
   "status": "open",
   "category": "missing_dx",
   "priority": 38,
   "provider": null,
   "severity": "high",
   "direction": "compliance",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-33140055",
   "fix": "Send the underpaid-line list to the payer for reprocessing.",
   "title": "Blue Cross underpaid 11102 on 43 lines",
   "detail": "Paid $248.54 less than the contract/fee schedule in the audit period (annualized in the dollar figure). Add these to an appeal list.",
   "engine": "underpayment",
   "status": "open",
   "category": "underpaid_cpt",
   "priority": 29,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 259.19
  },
  {
   "id": "f-80150576",
   "fix": "Add modifier 25 only when a separate E/M is documented; scrub pairs before billing.",
   "title": "Dr. Maya Patel: 5 code pairs billed without the needed modifier",
   "detail": "E/M or procedure bundled by an NCCI edit and billed without modifier 25/59/X. 2 of these lines were denied. Commercial claims checked as an industry-standard rule.",
   "engine": "ncci",
   "status": "open",
   "category": "ptp_missing_modifier",
   "priority": 25,
   "provider": "Dr. Maya Patel",
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
   "dollar_impact": 237.88
  },
  {
   "id": "f-81989991",
   "fix": "Set weekly A/R follow-up on balances over 60 days.",
   "title": "Net collection rate is 78.94%",
   "detail": "Target is 96% or higher. You collect less than you are allowed to.",
   "engine": "ar",
   "status": "open",
   "category": "net_collection_rate",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-38188799",
   "fix": "Code to the highest specificity and link a diagnosis to every line.",
   "title": "Dr. Owen Brooks uses unspecified diagnosis codes on 37.89% of lines",
   "detail": "Over 20% is a flag. Unspecified codes can trigger medical-necessity denials.",
   "engine": "icd10",
   "status": "open",
   "category": "unspecified_dx",
   "priority": 25,
   "provider": "Dr. Owen Brooks",
   "severity": "medium",
   "direction": "compliance",
   "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
   "dollar_impact": 0
  },
  {
   "id": "f-64353981",
   "fix": "Set weekly A/R follow-up on balances over 60 days.",
   "title": "21.21% of A/R is over 90 days old",
   "detail": "Target is under 15%. Old balances get harder to collect.",
   "engine": "ar",
   "status": "open",
   "category": "ar_over_90",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-85211863",
   "fix": "Audit a sample of modifier 25 visits for separate documentation.",
   "title": "Dr. Maya Patel uses modifier 25 on 96.6% of visits with a minor procedure",
   "detail": "Practice average is 78.91%; review threshold is 80%. Each use needs a separately documented visit.",
   "engine": "modifiers",
   "status": "open",
   "category": "mod25_rate",
   "priority": 25,
   "provider": "Dr. Maya Patel",
   "severity": "medium",
   "direction": "compliance",
   "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
   "dollar_impact": 0
  },
  {
   "id": "f-14634709",
   "fix": "Audit a sample of modifier 25 visits for separate documentation.",
   "title": "11 visits billed inside a surgical global period",
   "detail": "Follow-up care in the global period is included in the procedure payment unless an exception modifier applies (24, 25, 57, 58, 78, 79).",
   "engine": "modifiers",
   "status": "open",
   "category": "global_period",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "compliance",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-14260362",
   "fix": "Correct unit counts and code pairs before submission.",
   "title": "11102 billed over its unit limit on 8 encounters",
   "detail": "Medically Unlikely Edit allows 1 unit(s) per patient per day.",
   "engine": "ncci",
   "status": "open",
   "category": "mue",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "compliance",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-52505275",
   "fix": "Request a documentation audit (Tier 2) to confirm E/M levels.",
   "title": "Dr. Maya Patel bills high new-patient E/M levels more than peers (screening)",
   "detail": "73.56% of new-patient visits are 99204/99205 vs a 26.00% benchmark. This is a screening flag, not a coding error; a chart review is needed.",
   "engine": "em_distribution",
   "status": "open",
   "category": "em_high",
   "priority": 25,
   "provider": "Dr. Maya Patel",
   "severity": "medium",
   "direction": "overcode",
   "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
   "dollar_impact": 0
  },
  {
   "id": "f-51473798",
   "fix": "Fix NPI / enrollment records with NPPES, PECOS and each payer.",
   "title": "New providers see patients before enrollment is complete",
   "detail": "Questionnaire answer. Visits before enrollment are often denied and cannot be rebilled.",
   "engine": "enrollment",
   "status": "open",
   "category": "pre_enrollment_visits",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "compliance",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-49033956",
   "fix": "Request a documentation audit (Tier 2) to confirm E/M levels.",
   "title": "Dr. Maya Patel bills high established-patient E/M levels more than peers (screening)",
   "detail": "71.01% of established-patient visits are 99214/99215 vs a 40.00% benchmark. This is a screening flag, not a coding error; a chart review is needed.",
   "engine": "em_distribution",
   "status": "open",
   "category": "em_high",
   "priority": 25,
   "provider": "Dr. Maya Patel",
   "severity": "medium",
   "direction": "overcode",
   "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
   "dollar_impact": 0
  },
  {
   "id": "f-40172870",
   "fix": "Work denials within 7 days and appeal the recoverable ones.",
   "title": "Medicare denial rate is 7.63%",
   "detail": "81 of 1061 lines were denied (7.16% of billed dollars). Target: under 5%.",
   "engine": "denials",
   "status": "open",
   "category": "denial_rate",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-85037823",
   "fix": "Coder education on dermatology procedure coding rules.",
   "title": "8 encounters with more than one primary biopsy code",
   "detail": "Only one primary biopsy code (11102/11104/11106) per encounter; extra biopsies use the add-on codes (11103/11105/11107).",
   "engine": "specialty",
   "status": "open",
   "category": "biopsy_primary_codes",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "compliance",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-8622541",
   "fix": "Coder education on dermatology procedure coding rules.",
   "title": "5 encounters with 17004 billed together with 17000/17003",
   "detail": "17004 (15+ lesions) is billed alone, not with 17000 or 17003.",
   "engine": "specialty",
   "status": "open",
   "category": "premalignant_destruction",
   "priority": 25,
   "provider": null,
   "severity": "medium",
   "direction": "compliance",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-26645724",
   "fix": "Set weekly A/R follow-up on balances over 60 days.",
   "title": "Days in A/R is 45.7 (fair)",
   "detail": "Good is under 35 days; over 50 is a problem.",
   "engine": "ar",
   "status": "open",
   "category": "days_in_ar",
   "priority": 12,
   "provider": null,
   "severity": "low",
   "direction": "info",
   "provider_id": null,
   "dollar_impact": 0
  },
  {
   "id": "f-42551779",
   "fix": "Fix charge-entry workflow and add duplicate checks.",
   "title": "Dr. Owen Brooks: charges entered 8 days after the visit (median)",
   "detail": "Target is 5 days or less. Slow charge entry delays payment and risks timely-filing denials.",
   "engine": "hygiene",
   "status": "open",
   "category": "charge_lag",
   "priority": 12,
   "provider": "Dr. Owen Brooks",
   "severity": "low",
   "direction": "info",
   "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
   "dollar_impact": 0
  }
 ],
 "headline": {
  "usd": 25348.95,
  "label": "Estimated annual revenue opportunity",
  "buckets": {
   "underpayments_usd": 897.92,
   "em_undercoding_usd": 6069.53,
   "aged_ar_at_risk_usd": 2700,
   "recoverable_denials_usd": 3201.65,
   "bundling_denials_avoidable_usd": 4491.54,
   "preventable_future_denials_usd": 7988.31
  },
  "compliance": {
   "low": 0,
   "high": 2,
   "medium": 9,
   "critical": 0
  }
 },
 "workflow": {
  "band": "high",
  "score": 58,
  "source": "questionnaire",
  "top_answers": [
   {
    "answer": "At first visit only",
    "points": 10,
    "question": "When is eligibility verified?"
   },
   {
    "answer": "Provider only",
    "points": 8,
    "question": "Who assigns codes?"
   },
   {
    "answer": "Never",
    "points": 7,
    "question": "When was your last coding audit?"
   }
  ],
  "elig_auth_share_pct": 49.2,
  "elig_auth_denied_usd": 10988.93
 },
 "narrative": {
  "source": "template",
  "model": null,
  "paragraphs": [
   "We found an estimated $25,349 in annual revenue opportunity for Maple Grove Dermatology. The largest areas are preventable future denials ($7,988), possible E/M undercoding ($6,070) and avoidable bundling denials ($4,492). All amounts are estimates based on the data provided.",
   "On revenue cycle health, Blue Cross has the highest denial rate at 13.73%, days in A/R is 45.7, the net collection rate is 78.94% and 21.21% of A/R is over 90 days old.",
   "We also flagged 2 high and 9 medium compliance items. These are screening results, not a finding of overpayment, and are shown separately from the revenue amount."
  ],
  "next_steps": [
   "Request a documentation audit (Tier 2) to confirm E/M levels.",
   "Work denials within 7 days and appeal the recoverable ones.",
   "Add modifier 25 only when a separate E/M is documented; scrub pairs before billing."
  ]
 },
 "compliance": {
  "exclusion": {
   "status": "ok",
   "message": null,
   "leie_version": "Sample list",
   "people": [
    {
     "name": "Dr. Maya Patel",
     "type": "provider",
     "source": "LEIE",
     "result": "clear",
     "checked_at": "2026-09-20",
     "data_version": "sample"
    },
    {
     "name": "Dr. Owen Brooks",
     "type": "provider",
     "source": "LEIE",
     "result": "clear",
     "checked_at": "2026-09-20",
     "data_version": "sample"
    },
    {
     "name": "Front desk staff",
     "type": "staff",
     "source": "LEIE",
     "result": "clear",
     "checked_at": "2026-09-20",
     "data_version": "sample"
    }
   ]
  },
  "enrollment": {
   "note": null,
   "providers": [
    {
     "npi": "1111111111",
     "nppes": "A",
     "pecos": true,
     "issues": [],
     "provider": "Dr. Maya Patel",
     "taxonomy": "Dermatology",
     "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047"
    },
    {
     "npi": "2222222222",
     "nppes": "A",
     "pecos": true,
     "issues": [],
     "provider": "Dr. Owen Brooks",
     "taxonomy": "Dermatology",
     "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782"
    }
   ]
  }
 },
 "disclaimer": "This report is based on a limited screening sample and data provided by the practice. Findings identify potential areas of risk and opportunity and are not a determination of overpayment, fraud, or legal liability. Dollar amounts are estimates. Practices with potential overpayment findings should consult qualified healthcare counsel before taking action.",
 "scorecards": [
  {
   "name": "Dr. Maya Patel",
   "specialty": "Dermatology",
   "top_issues": [
    {
     "title": "Dr. Maya Patel bills high established-patient E/M levels more than peers (screening)",
     "severity": "medium",
     "dollar_impact": 0
    },
    {
     "title": "Dr. Maya Patel bills high new-patient E/M levels more than peers (screening)",
     "severity": "medium",
     "dollar_impact": 0
    },
    {
     "title": "Dr. Maya Patel uses modifier 25 on 96.6% of visits with a minor procedure",
     "severity": "medium",
     "dollar_impact": 0
    }
   ],
   "provider_id": "Dr. Maya Patel",
   "accuracy_note": "Coding accuracy requires the documentation audit (Tier 2).",
   "dollars_missed": 237.88,
   "mod25_rate_pct": 96.62,
   "dollars_at_risk": 0,
   "education_focus": "E/M level selection (MDM or time)",
   "em_distribution": [
    {
     "lines": 552,
     "status": "assessed",
     "provider": "Dr. Maya Patel",
     "share_pct": {
      "99212": 4.35,
      "99213": 24.64,
      "99214": 46.56,
      "99215": 24.46
     },
     "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
     "patient_type": "established",
     "benchmark_pct": {
      "99212": 12,
      "99213": 48,
      "99214": 34,
      "99215": 6
     },
     "share_top2_pct": 71.01,
     "benchmark_top2_pct": 40
    },
    {
     "lines": 87,
     "status": "assessed",
     "provider": "Dr. Maya Patel",
     "share_pct": {
      "99202": 5.75,
      "99203": 20.69,
      "99204": 43.68,
      "99205": 29.89
     },
     "provider_id": "748eb8ff-4798-4a70-b348-d27f47155047",
     "patient_type": "new",
     "benchmark_pct": {
      "99202": 22,
      "99203": 52,
      "99204": 22,
      "99205": 4
     },
     "share_top2_pct": 73.56,
     "benchmark_top2_pct": 26
    }
   ],
   "unspecified_dx_pct": 18.15
  },
  {
   "name": "Dr. Owen Brooks",
   "specialty": "Dermatology",
   "top_issues": [
    {
     "title": "Dr. Owen Brooks may be undercoding established-patient E/M visits (screening)",
     "severity": "medium",
     "dollar_impact": 6069.53
    },
    {
     "title": "Dr. Owen Brooks: 68 code pairs billed without the needed modifier",
     "severity": "medium",
     "dollar_impact": 4253.67
    },
    {
     "title": "Dr. Owen Brooks uses unspecified diagnosis codes on 37.89% of lines",
     "severity": "medium",
     "dollar_impact": 0
    }
   ],
   "provider_id": "Dr. Owen Brooks",
   "accuracy_note": "Coding accuracy requires the documentation audit (Tier 2).",
   "dollars_missed": 10323.2,
   "mod25_rate_pct": 61.86,
   "dollars_at_risk": 0,
   "education_focus": "E/M level selection (MDM or time)",
   "em_distribution": [
    {
     "lines": 539,
     "status": "assessed",
     "provider": "Dr. Owen Brooks",
     "share_pct": {
      "99212": 32.84,
      "99213": 53.62,
      "99214": 10.76,
      "99215": 2.78
     },
     "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
     "patient_type": "established",
     "benchmark_pct": {
      "99212": 12,
      "99213": 48,
      "99214": 34,
      "99215": 6
     },
     "share_top2_pct": 13.54,
     "benchmark_top2_pct": 40
    },
    {
     "lines": 96,
     "status": "assessed",
     "provider": "Dr. Owen Brooks",
     "share_pct": {
      "99202": 34.38,
      "99203": 50,
      "99204": 14.58,
      "99205": 1.04
     },
     "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
     "patient_type": "new",
     "benchmark_pct": {
      "99202": 22,
      "99203": 52,
      "99204": 22,
      "99205": 4
     },
     "share_top2_pct": 15.63,
     "benchmark_top2_pct": 26
    }
   ],
   "unspecified_dx_pct": 37.89
  }
 ],
 "action_plan": [
  {
   "id": "f-75130575",
   "fix": "Request a documentation audit (Tier 2) to confirm E/M levels.",
   "title": "Dr. Owen Brooks may be undercoding established-patient E/M visits (screening)",
   "detail": "13.54% of established-patient visits are 99214/99215 vs a 40.00% benchmark. About 143 visits would need to move up one level to reach it. Screening estimate, not a coding error.",
   "engine": "em_distribution",
   "status": "open",
   "category": "em_low",
   "priority": 75,
   "provider": "Dr. Owen Brooks",
   "severity": "medium",
   "direction": "undercode",
   "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
   "dollar_impact": 6069.53
  },
  {
   "id": "f-18801518",
   "fix": "Work denials within 7 days and appeal the recoverable ones.",
   "title": "Denied claims you can still appeal",
   "detail": "Denials still inside the appeal window. Estimate = expected payment x 50% historical overturn rate.",
   "engine": "denials",
   "status": "open",
   "category": "recoverable",
   "priority": 75,
   "provider": null,
   "severity": "high",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 3201.65
  },
  {
   "id": "f-90729611",
   "fix": "Add modifier 25 only when a separate E/M is documented; scrub pairs before billing.",
   "title": "Dr. Owen Brooks: 68 code pairs billed without the needed modifier",
   "detail": "E/M or procedure bundled by an NCCI edit and billed without modifier 25/59/X. 48 of these lines were denied. Commercial claims checked as an industry-standard rule.",
   "engine": "ncci",
   "status": "open",
   "category": "ptp_missing_modifier",
   "priority": 71,
   "provider": "Dr. Owen Brooks",
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": "b8454dff-6023-49ea-a261-9ef56280f782",
   "dollar_impact": 4253.67
  },
  {
   "id": "f-71512171",
   "fix": "Run real-time eligibility checks before every visit.",
   "title": "Preventable eligibility denials",
   "detail": "54 lines denied for eligibility. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "eligibility",
   "priority": 67,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 3340.47
  },
  {
   "id": "f-49721633",
   "fix": "Set weekly A/R follow-up on balances over 60 days.",
   "title": "Old A/R at risk (over 120 days)",
   "detail": "Estimate: $9000.00 over 120 days x 30% assumed collectable.",
   "engine": "ar",
   "status": "open",
   "category": "aged_ar",
   "priority": 58,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 2700
  },
  {
   "id": "f-51786087",
   "fix": "Track prior authorizations in a log with expiry dates.",
   "title": "Preventable prior auth denials",
   "detail": "35 lines denied for prior auth. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "prior_auth",
   "priority": 54,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 2154
  },
  {
   "id": "f-20911564",
   "fix": "Check diagnosis-to-procedure coverage (LCD) before billing.",
   "title": "Preventable medical necessity denials",
   "detail": "21 lines denied for medical necessity. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "medical_necessity",
   "priority": 50,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 1229.26
  },
  {
   "id": "f-62255905",
   "fix": "Add claim scrubber rules for required fields before submission.",
   "title": "Preventable missing info denials",
   "detail": "19 lines denied for missing info. Fixing the front-end or billing step can prevent these.",
   "engine": "denials",
   "status": "open",
   "category": "missing_info",
   "priority": 46,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 903.79
  },
  {
   "id": "f-71474746",
   "fix": "Submit claims within 5 days of the visit; monitor filing deadlines.",
   "title": "2 timely filing denials",
   "detail": "Claims denied because they were filed too late. These cannot be recovered.",
   "engine": "denials",
   "status": "open",
   "category": "timely_filing",
   "priority": 46,
   "provider": null,
   "severity": "high",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 271.87
  },
  {
   "id": "f-89818979",
   "fix": "Send the underpaid-line list to the payer for reprocessing.",
   "title": "Blue Cross underpaid 99214 on 87 lines",
   "detail": "Paid $612.48 less than the contract/fee schedule in the audit period (annualized in the dollar figure). Add these to an appeal list.",
   "engine": "underpayment",
   "status": "open",
   "category": "underpaid_cpt",
   "priority": 42,
   "provider": null,
   "severity": "medium",
   "direction": "lost_revenue",
   "provider_id": null,
   "dollar_impact": 638.73
  }
 ],
 "revenue_cycle": {
  "status": "ok",
  "ar_as_of": "2026-09-15",
  "total_ar": 66000,
  "ar_buckets": [
   {
    "bucket": "0-30",
    "balance": 31000
   },
   {
    "bucket": "31-60",
    "balance": 14000
   },
   {
    "bucket": "61-90",
    "balance": 7000
   },
   {
    "bucket": "91-120",
    "balance": 5000
   },
   {
    "bucket": "120+",
    "balance": 9000
   }
  ],
  "ar_by_payer": [
   {
    "payer": "Blue Cross",
    "bucket": "0-30",
    "balance": 15000
   },
   {
    "payer": "Blue Cross",
    "bucket": "120+",
    "balance": 7000
   },
   {
    "payer": "Blue Cross",
    "bucket": "31-60",
    "balance": 8000
   },
   {
    "payer": "Blue Cross",
    "bucket": "61-90",
    "balance": 4500
   },
   {
    "payer": "Blue Cross",
    "bucket": "91-120",
    "balance": 3500
   },
   {
    "payer": "Medicare",
    "bucket": "0-30",
    "balance": 16000
   },
   {
    "payer": "Medicare",
    "bucket": "120+",
    "balance": 2000
   },
   {
    "payer": "Medicare",
    "bucket": "31-60",
    "balance": 6000
   },
   {
    "payer": "Medicare",
    "bucket": "61-90",
    "balance": 2500
   },
   {
    "payer": "Medicare",
    "bucket": "91-120",
    "balance": 1500
   }
  ],
  "collections_trend": [
   {
    "month": "2025-10",
    "charges": 43152.5,
    "payments": 1240.9
   },
   {
    "month": "2025-11",
    "charges": 36605,
    "payments": 10877.2
   },
   {
    "month": "2025-12",
    "charges": 45267.5,
    "payments": 12690.7
   },
   {
    "month": "2026-01",
    "charges": 47160,
    "payments": 13867.9
   },
   {
    "month": "2026-02",
    "charges": 34475,
    "payments": 12243.2
   },
   {
    "month": "2026-03",
    "charges": 47150,
    "payments": 12045.4
   },
   {
    "month": "2026-04",
    "charges": 45867.5,
    "payments": 13864.04
   },
   {
    "month": "2026-05",
    "charges": 47955,
    "payments": 16121.88
   },
   {
    "month": "2026-06",
    "charges": 46817.5,
    "payments": 13941.66
   },
   {
    "month": "2026-07",
    "charges": 46695,
    "payments": 14703.08
   },
   {
    "month": "2026-08",
    "charges": 43272.5,
    "payments": 13368.72
   },
   {
    "month": "2026-09",
    "charges": 22237.5,
    "payments": 12911.76
   },
   {
    "month": "2026-10",
    "charges": 0,
    "payments": 6033.58
   }
  ]
 },
 "underpayments": {
  "note": "Commercial payers without an uploaded fee schedule are not checked. Upload contracts to include them.",
  "lines": 130,
  "by_cpt": [
   {
    "cpt": "99214",
    "usd": 612.48,
    "lines": 87,
    "payer": "Blue Cross"
   },
   {
    "cpt": "11102",
    "usd": 248.54,
    "lines": 43,
    "payer": "Blue Cross"
   }
  ],
  "by_payer": [
   {
    "usd": 861.02,
    "lines": 130,
    "payer": "Blue Cross"
   }
  ],
  "period_usd": 861.02,
  "annualized_usd": 897.92,
  "payers_without_contract": []
 }
} as unknown as ReportPayload;
