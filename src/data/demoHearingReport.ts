export type RcmBlock = { kind: string; value?: string; detail?: string; tone?: string; extra?: string[]; cells?: string[]; number?: string; timing?: string; href?: string; score?: number; items?: {label?: string; text?: string; value?: number}[] };
export type RcmAuditReport = { template: "rcm_ar_audit"; practiceName: string; practiceShort: string; brandName: string; specialtyLine: string; headerBrand: string; tagline: string; reportDate: string; footer: string; reportTitle: string; banner: string; pdfName: string; pages: {number: number; nav: string; eyebrow: string; title: string; blocks: RcmBlock[]}[] };
export const demoHearingReport: RcmAuditReport = {
  "template": "rcm_ar_audit",
  "practiceName": "Bayview Hearing Associates (BVHA)",
  "practiceShort": "BVHA",
  "brandName": "Clearwave Hearing",
  "specialtyLine": "Clearwave Hearing · Audiology & Hearing Aids · New York",
  "headerBrand": "UControl Billing",
  "tagline": "Revenue Cycle Management · Brentwood, NY",
  "reportDate": "September 2026",
  "footer": "Confidential · Contains PHI · ucontrolbilling.com · (631) 652-3106",
  "reportTitle": "Revenue Cycle & A/R Audit",
  "banner": "Sample data",
  "pdfName": "BVHA_Revenue_Cycle_Audit_UControl_Billing.pdf",
  "pages": [
    {
      "number": 1,
      "nav": "Cover",
      "eyebrow": "PRACTICE AUDIT REPORT",
      "title": "Revenue Cycle & A/R Audit",
      "blocks": [
        {
          "kind": "stat",
          "value": "$409,906",
          "detail": "Insurance A/R reviewed",
          "tone": "navy"
        },
        {
          "kind": "stat",
          "value": "84%",
          "detail": "of A/R over 120 days",
          "tone": "rust"
        },
        {
          "kind": "stat",
          "value": "$534,952",
          "detail": "Written off since Sept 2024",
          "tone": "rust"
        },
        {
          "kind": "stat",
          "value": "26/100",
          "detail": "Practice score (target 85+)",
          "tone": "rust"
        },
        {
          "kind": "info",
          "items": [
            {
              "label": "SCOPE",
              "text": "Insurance aging run 9/18/26 and worked through 9/21/26 (50 pages, all providers); Pending Chart, Missing Claims and Write-off logs dated 9/25/26."
            },
            {
              "label": "STANDARD APPLIED",
              "text": "Every claim group checked against CMS, NY Medicaid (eMedNY), Anthem (Empire) BCBS, FEP and EmblemHealth rules as of 9/29/26."
            },
            {
              "label": "PREPARED BY",
              "text": "UControl Billing / Practice Revenue Management Inc."
            },
            {
              "label": "DATE",
              "text": "September 29, 2026"
            }
          ]
        },
        {
          "kind": "text",
          "value": "Confidential. This report contains protected health information and is intended only for authorized BVHA staff. Findings are drawn from billing records; each should be confirmed against the clinical chart. Recovery figures are estimates."
        },
        {
          "kind": "contact",
          "value": "37 Grand Blvd, Brentwood, NY 11717",
          "detail": "(631) 652-3106 · info@ucontrolbilling.com · ucontrolbilling.com"
        }
      ]
    },
    {
      "number": 2,
      "nav": "Bottom line",
      "eyebrow": "THE BOTTOM LINE",
      "title": "BVHA is dispensing hearing aids it is not getting paid for",
      "blocks": [
        {
          "kind": "text",
          "value": "This is a practice in revenue-cycle distress. The money is not being lost at the payer; it is being lost inside the practice, before and after claims go out."
        },
        {
          "kind": "stat",
          "value": "$342,902",
          "detail": "of A/R is past 120 days. Industry data puts collection odds at that age below 30%.",
          "tone": "rust"
        },
        {
          "kind": "stat",
          "value": "≈ $22,000",
          "detail": "in charges written off every month since September 2024 ($534,952 in total).",
          "tone": "rust"
        },
        {
          "kind": "stat",
          "value": "58",
          "detail": "services dispensed or performed and never billed; 11 already past 90-day filing windows.",
          "tone": "blue"
        },
        {
          "kind": "callout",
          "value": "RED FLAG: EMPIRE BCBS IS WATCHING THIS PRACTICE",
          "detail": "Anthem (Empire) has placed the provider on **Special Investigations Unit prepayment review**. Every BCBS hearing-aid claim is now read against the chart before it pays. At the same time, we found hearing aids billed **before they were dispensed** and a claim billed to **two primary payers**. Left uncorrected, these create overpayment and false-claim exposure, not just denials.",
          "tone": "flag"
        },
        {
          "kind": "heading",
          "value": "If nothing changes in the next 90 days"
        },
        {
          "kind": "bullet",
          "value": "More of the 58 unbilled services cross the 90- and 120-day filing limits each week and become permanently uncollectible."
        },
        {
          "kind": "bullet",
          "value": "BCBS hearing-aid claims keep failing SIU review for the same documentation gaps, and cash from BVHA's largest payer stays frozen."
        },
        {
          "kind": "bullet",
          "value": "Write-offs continue at roughly $22,000 a month in charges, with no reason codes to show which were winnable."
        },
        {
          "kind": "bullet",
          "value": "Payments already received stay unposted, so the practice keeps managing from an A/R number that is wrong."
        },
        {
          "kind": "callout",
          "value": "The good news",
          "detail": "Every one of these problems is a process failure with a known fix. None requires new software. The first two weeks of the action plan (page 13) stop the bleeding, and pages 14–16 set out exactly who does what; the next 60–90 days keep it from starting again.",
          "tone": "info"
        }
      ]
    },
    {
      "number": 3,
      "nav": "Scorecard",
      "eyebrow": "PRACTICE SCORECARD",
      "title": "Practice score: 26/100. Target: 85+.",
      "blocks": [
        {
          "kind": "score",
          "value": "26",
          "detail": "out of 100",
          "extra": [
            "CRITICAL · GRADE F",
            "UControl's assessment across eight revenue-cycle functions, each scored 0–10 from the evidence in the practice's own files. A well-run hearing-care practice scores 85+; 60 is the minimum we would consider stable.",
            "0–39 Critical   40–69 At risk   70–84 Stable   85–100 Best practice"
          ]
        },
        {
          "kind": "scale",
          "extra": [
            "BVHA today: 26",
            "90-day target: 60",
            "6-month target: 85+"
          ]
        },
        {
          "kind": "scoreRow",
          "value": "A/R aging health",
          "detail": "96% of A/R over 90 days vs. <10–13.5% benchmark",
          "score": 1
        },
        {
          "kind": "scoreRow",
          "value": "Documentation & coding compliance",
          "detail": "SIU prepayment review; 26 BCBS denials for records not supporting the code; DOS before dispensing",
          "score": 2
        },
        {
          "kind": "scoreRow",
          "value": "Write-off governance",
          "detail": "$534,952 written off with no reason codes; duplicate and swapped entries",
          "score": 2
        },
        {
          "kind": "scoreRow",
          "value": "Charge capture",
          "detail": "58 services unbilled; 17 over 60 days old",
          "score": 3
        },
        {
          "kind": "scoreRow",
          "value": "Front-end eligibility & authorization",
          "detail": "OON on EPO plans, FEP without prior approval, wrong primary payer",
          "score": 3
        },
        {
          "kind": "scoreRow",
          "value": "Payment posting",
          "detail": "~$23,800 paid but unposted; one check cashed in Aug 2025",
          "score": 3
        },
        {
          "kind": "scoreRow",
          "value": "Denial management & follow-up",
          "detail": "Median 437 days on the Pending Chart; 46 accounts untouched since 6/16/25",
          "score": 3
        },
        {
          "kind": "scoreRow",
          "value": "Payer-rule application",
          "detail": "FEP cap, Medicaid invoice pricing and filing limits not applied at submission",
          "score": 4
        },
        {
          "kind": "text",
          "value": "Green line = best-practice level (8.5 / 10). Scores reflect billing records only and will be re-measured after 90 days on a full aging and claim-level data."
        }
      ]
    },
    {
      "number": 4,
      "nav": "Benchmarks",
      "eyebrow": "INDUSTRY BENCHMARKS",
      "title": "Against industry benchmarks, BVHA is off the chart on every measurable metric",
      "blocks": [
        {
          "kind": "text",
          "value": "Benchmarks from MGMA, HFMA and AHA as reported by the sources below. Where the files do not contain the data, we say so rather than estimate; those four metrics will be measured in the first 30 days."
        },
        {
          "kind": "columns",
          "cells": [
            "Metric",
            "BVHA",
            "Benchmark",
            "Gap",
            "Status"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "A/R over 90 days",
            "96.2%",
            "Under 10% (HFMA); MGMA ≈ 13.5%",
            "≈ 7–10× the benchmark",
            "Critical"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "A/R over 120 days",
            "83.7%",
            "Under 5% (best practice)",
            "≈ 17× the benchmark",
            "Critical"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Collectibility of 120+ A/R",
            "$342,902 at risk",
            "Under 30% typically collected",
            "Most will not be collected",
            "Critical"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Unbilled services",
            "58 open; 17 over 60 days",
            "0 older than 7 days (UControl standard)",
            "11 already past 90-day windows",
            "Critical"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Payment posting lag",
            "Payments from Aug 2025 unposted",
            "Within 2 business days (UControl standard)",
            "~$23,800 of A/R overstated",
            "Critical"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Write-offs",
            "≈ $22,000 / month in charges",
            "Every write-off coded and approved",
            "No reason codes on 233 entries",
            "Critical"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Denial rate",
            "Not measurable from files",
            "Under 5% target; MGMA ≈ 8%; AHA 2024 avg 11.8%",
            "47 BCBS hearing-aid lines denied or pending",
            "Data needed"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Clean claim rate",
            "Not measurable from files",
            "Above 95%",
            "Invoices and records requested on most hearing-aid claims",
            "Data needed"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Days in A/R",
            "Not measurable from files",
            "30–40 days; under 35 is healthy",
            "Aging mix points far above",
            "Data needed"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Net collection rate",
            "Not measurable from files",
            "95% minimum; MGMA ≈ 96%",
            "Write-off volume points well below",
            "Data needed"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Cost of each denial",
            "47+ reworked BCBS lines",
            "$25–$30 per reworked claim",
            "Rework is repeated, not resolved",
            "At risk"
          ]
        },
        {
          "kind": "heading",
          "value": "BENCHMARK SOURCES"
        },
        {
          "kind": "links",
          "extra": [
            "HFMA / MGMA aging and NCR targets (Persistex summary)",
            "AHA 2024 denial rate; under-5% target",
            "Days in A/R, clean claim rate",
            "MGMA A/R over 90 days, denial rate, NCR (ProMD summary)",
            "Collection probability by age; 120+ under 5%; rework cost"
          ],
          "href": "#"
        }
      ]
    },
    {
      "number": 5,
      "nav": "Team gaps",
      "eyebrow": "WHERE THE TEAM IS FALLING SHORT",
      "title": "This is not an effort problem. It is an ownership problem.",
      "blocks": [
        {
          "kind": "text",
          "value": "The billing notes show real daily effort: calls logged, portals checked, records uploaded. But the handoffs between front desk, clinical staff, billing and management are broken, so the same claims come back again and again."
        },
        {
          "kind": "team",
          "value": "Front desk & intake",
          "detail": "Plan type, network, hearing-aid benefit, prior approval and referral are not verified before fittings.",
          "extra": [
            "Out-of-network fittings on EPO plans (Kapoor, Lenz, Mendel); FEP hearing aids with no prior approval (A. Jordan); wrong primary on file (Peters, Torres, Baxter, Leigh); no Medicare order (Ansel)."
          ]
        },
        {
          "kind": "team",
          "value": "Charge entry",
          "detail": "Services are not entered, and hearing aids are entered on the fitting-visit date instead of the dispensing date.",
          "extra": [
            "58 services never billed; Alvarez, Persaud and Ellison billed months before dispensing."
          ]
        },
        {
          "kind": "team",
          "value": "Clinical documentation",
          "detail": "Records sent to payers do not support the code billed, and dispensing forms, invoices and delivery receipts are missing.",
          "extra": [
            "26 BCBS denials for records not supporting V5261; Serrano and Guerra waiting on dispensing form or invoice."
          ]
        },
        {
          "kind": "team",
          "value": "Billing & A/R",
          "detail": "The team is working accounts every day, but work repeats instead of closing and is not escalated.",
          "extra": [
            "Records re-uploaded four times with no reference (Mirza); 46 accounts untouched since the 6/16/25 batch; EOBs printed and \"sent to office\" instead of posted."
          ]
        },
        {
          "kind": "team",
          "value": "Practice management",
          "detail": "No one owns decisions the billing team is waiting on, or the Empire relationship.",
          "extra": [
            "Pending Chart items unanswered a median 437 days; Empire rep contact outstanding since January 2024; SIU letter not actioned; write-offs approved \"per office\" with no reason."
          ]
        },
        {
          "kind": "callout",
          "value": "What has to change",
          "detail": "Each function needs a named owner, a written checklist and a turnaround time: intake verified before every fitting, charges entered within 24 hours of dispensing, a complete hearing-aid packet on every claim, office answers to billing questions within 3 business days, and every write-off coded and approved. Role-by-role recommendations for the owner, practice manager and billing team are on pages 14–16.",
          "tone": "info"
        }
      ]
    },
    {
      "number": 6,
      "nav": "Executive summary",
      "eyebrow": "EXECUTIVE SUMMARY",
      "title": "Most of this A/R is aged, and most of the loss happens before claims are ever worked",
      "blocks": [
        {
          "kind": "text",
          "value": "BVHA carries **$409,906** in insurance A/R. **84% ($342,902)** is over 120 days old, and BCBS NY alone is **$239,065 (58%)**. The larger losses sit outside the aging report."
        },
        {
          "kind": "stat",
          "value": "58",
          "detail": "services never billed (52 hearing aids): $125K–$380K in charges",
          "tone": "blue"
        },
        {
          "kind": "stat",
          "value": "$534,952",
          "detail": "written off since Sept 2024; $496,790 of it hearing aids",
          "tone": "rust"
        },
        {
          "kind": "stat",
          "value": "~$23,800",
          "detail": "already paid but not posted to accounts",
          "tone": "navy"
        },
        {
          "kind": "heading",
          "value": "What the guideline review changed"
        },
        {
          "kind": "text",
          "value": "Checked against CMS and New York payer rules, **most denials in this A/R are valid under payer policy**, not payer error. That changes what is realistically collectible:"
        },
        {
          "kind": "bullet",
          "value": "**FEP (federal employee) members** are capped at $2,500 for hearing aids every 5 calendar years, fees and batteries included. About **$8,500** above the cap is patient responsibility."
        },
        {
          "kind": "bullet",
          "value": "**Medicaid managed care** pays hearing aids at invoice cost. The **$56,346** in \"partial payment\" disputes is most likely a contractual adjustment, not an underpayment."
        },
        {
          "kind": "bullet",
          "value": "**Anthem (Empire) commercial** requires claims within 120 days of service, so most 2023–2024 BCBS balances cannot be recovered."
        },
        {
          "kind": "bullet",
          "value": "**One claim is due today:** Alvarez (acct 4101) must be resubmitted with the 6/1/26 dispensing date by 9/29/26."
        },
        {
          "kind": "heading",
          "value": "Top priorities"
        },
        {
          "kind": "ordered",
          "value": "Respond to the Empire SIU prepayment review and hold claims billed before the dispensing date.",
          "number": "1"
        },
        {
          "kind": "ordered",
          "value": "Bill the 58 missing services, oldest first, before filing windows close.",
          "number": "2"
        },
        {
          "kind": "ordered",
          "value": "Post the ~$23,800 already paid and move patient balances to patients.",
          "number": "3"
        },
        {
          "kind": "ordered",
          "value": "Submit every hearing-aid claim with invoice, dispensing form and signed proof of delivery.",
          "number": "4"
        },
        {
          "kind": "ordered",
          "value": "Verify plan type, network, benefit and authorization before every fitting.",
          "number": "5"
        },
        {
          "kind": "callout",
          "value": "Data caveat",
          "detail": "The aging includes transactions dated through 07/01/2026 only, so current and 30–60 day buckets show $0. A full aging is needed before final figures are confirmed.",
          "tone": "info"
        }
      ]
    },
    {
      "number": 7,
      "nav": "A/R snapshot",
      "eyebrow": "A/R SNAPSHOT",
      "title": "BCBS NY holds 58% of A/R, and nearly all of it is over 120 days",
      "blocks": [
        {
          "kind": "text",
          "value": "Aging by bucket, total insurance A/R of $409,906 (report run 9/18/26, transactions through 7/1/26):"
        },
        {
          "kind": "arBar",
          "items": [
            {
              "value": 3.8,
              "label": "60–90 days: $15,622",
              "text": ""
            },
            {
              "value": 12.5,
              "label": "90–120 days: $51,382",
              "text": "12.5%"
            },
            {
              "value": 83.7,
              "label": "Over 120 days: $342,902",
              "text": "83.7% over 120 days"
            }
          ]
        },
        {
          "kind": "columns",
          "cells": [
            "Payer",
            "Balance ($)",
            "120+ days ($)",
            "Main issue"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "BCBS NY (#184)",
            "239,065",
            "229,401",
            "Hearing-aid claims denied for coding or documentation; Pending Chart"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Emblem Health",
            "51,798",
            "32,379",
            "Invoice requests, $0 contract pricing, unit denials"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Healthcare Partners",
            "42,384",
            "28,158",
            "Partial payments disputed; invoice and timely-filing appeals"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Healthfirst",
            "22,380",
            "2,678",
            "$19,422 already paid, not posted"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "SOMOS Emblem",
            "21,836",
            "21,836",
            "Hearing-aid underpayment disputes at final follow-up"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "UHC Community Plan",
            "9,872",
            "7,474",
            "COB and proof-of-delivery denials"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "VNSNY Choice",
            "7,338",
            "7,188",
            "BCBS hearing-aid claim carried under the wrong payer"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Medicare",
            "4,508",
            "4,228",
            "Hearing aid under Medicare; 69210 denials"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Railroad Medicare",
            "3,498",
            "3,498",
            "Hearing aid under Medicare; portal account inactive"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "All others (9 payers)",
            "7,227",
            "6,062",
            "Small balances, rebills, paid-not-posted"
          ]
        },
        {
          "kind": "text",
          "value": "The VNSNY subtotal on the practice's report omits a $150 line (Falco); the report's grand total is correct."
        }
      ]
    },
    {
      "number": 8,
      "nav": "Compliance risks",
      "eyebrow": "COMPLIANCE RISKS",
      "title": "Seven compliance risks should be resolved before routine collection work continues",
      "blocks": [
        {
          "kind": "text",
          "value": "These come from billing records only; each should be confirmed against the clinical chart. Severity reflects potential payer-audit or regulatory exposure."
        },
        {
          "kind": "columns",
          "cells": [
            "Severity (chip)",
            "Risk (bold)",
            "Evidence",
            "Recommended response"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "High",
            "Empire BCBS SIU prepayment review",
            "BCBS note dated 7/29/25 (acct 4139) states the provider was placed on prepayment review and sent an SIU letter.",
            "Locate the SIU letter and respond through the named contact with a complete documentation package. One owner for all Empire correspondence."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "High",
            "Hearing aids billed before the dispensing date",
            "Alvarez: billed 3/12/26, dispensed 6/1/26. Persaud: billed 11/4/25, dispensed 3/24/26. Ellison: billed 8/21/24, dispensed 9/4/24.",
            "Hold affected claims. Look back at every hearing-aid claim, compare billed DOS to dispensing date, and correct before resubmitting."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "High",
            "Same service billed to two primary payers",
            "Tenzin (acct 4104) DOS 6/1/26 billed to BCBS and UHC Community. Joseph (acct 4105) carried under two BCBS entries.",
            "Confirm the true primary, void the duplicate and refund any duplicate payment."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Medium",
            "Cerumen removal (69210) billed to Medicare",
            "Medicare denied Lombardi (acct 4106): provider not eligible for the service.",
            "Confirm the rendering provider's credential. Medicare does not pay audiologists for 69210; a physician on the day of audiology testing bills G0268."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Medium",
            "Hearing aids carried under Medicare",
            "Harper $3,498 (Railroad Medicare); Pearson $3,698 (Medicare).",
            "Medicare excludes hearing aids. Move balances to the correct payer or patient; use the GY modifier only if a secondary needs a Medicare denial."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Medium",
            "Same four-test panel on nearly every exam",
            "92557, 92550, 92563 and 92587 billed together, including for pediatric patients.",
            "No NCCI conflict. Confirm a documented indication for each test, especially 92563, and a Medicare order or valid AB-modifier visit."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Medium",
            "Write-offs of Medicare cost-sharing",
            "Notes request office write-off of Medicare deductibles the secondary will not cover (e.g., Cruz, acct 4111).",
            "Adopt a written financial-hardship policy and bill patients unless hardship is documented."
          ]
        }
      ]
    },
    {
      "number": 9,
      "nav": "Guideline review",
      "eyebrow": "GUIDELINE REVIEW · CMS AND NEW YORK PAYER RULES",
      "title": "Most denials are consistent with payer policy, which lowers what is collectible",
      "blocks": [
        {
          "kind": "text",
          "value": "Each claim group was checked against the governing rule. Rules 1–5:"
        },
        {
          "kind": "columns",
          "cells": [
            "#",
            "Rule area (bold)",
            "Governing rule",
            "What BVHA's claims show",
            "Audit verdict"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "1",
            "Medicare: hearing aids",
            "Original Medicare excludes hearing aids by statute; direct-access audiology excludes exams for prescribing or fitting hearing aids.",
            "Harper ($3,498, Railroad Medicare) and Pearson ($3,698) carried under Medicare.",
            "Not collectible from Medicare. Bill with GY only if a secondary needs the denial; otherwise move to the correct payer or patient."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "2",
            "Medicare: audiology orders",
            "A physician/NPP order is required, except one direct-access visit per 12 months billed with modifier AB for non-acute hearing assessment.",
            "Ansel denied for no referring provider.",
            "Denial is valid. Capture the order at intake, or use AB only when the visit qualifies."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "3",
            "Medicare: cerumen removal",
            "Medicare does not pay audiologists for 69210; a physician on the same day as audiology testing bills G0268. Bilateral 69210 is one unit, no modifier 50.",
            "Lombardi denied; Baxter open; 69210 billed as one bilateral line.",
            "Valid if an audiologist rendered it. BVHA's one-unit billing is correct. Stop billing 69210 to Medicare unless a physician performs it."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4",
            "Audiology code pairs (NCCI)",
            "92557 bundles 92552/92553/92555/92556; 92550 bundles 92567/92568/92570.",
            "BVHA bills 92557 + 92550 + 92563 + 92587.",
            "Code set is valid. The risk is medical necessity: 92563 is a retrocochlear (site-of-lesion) test billed on nearly every exam."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5",
            "FEP (BCBS Federal, IDs \"R\" + 8 digits)",
            "Adult hearing aids limited to $2,500 every 5 calendar years; dispensing fees, fittings and batteries count toward the limit; prior approval required; member pays the excess.",
            "11 FEP accounts carry $2,500–$5,298 each; A. Jordan denied for no authorization; Lorenz paid exactly $2,500.",
            "Maximum plan liability is $2,500 per member per 5 years. About $8,500 above the cap is patient responsibility. Claims without prior approval are unlikely to be overturned."
          ]
        }
      ]
    },
    {
      "number": 10,
      "nav": "Guideline review",
      "eyebrow": "GUIDELINE REVIEW · CONTINUED",
      "title": "Rules 6–10: filing limits, Medicare-linked plans and Medicaid pricing",
      "blocks": [
        {
          "kind": "columns",
          "cells": [
            "#",
            "Rule area",
            "Governing rule",
            "What BVHA's claims show",
            "Audit verdict"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "6",
            "Anthem (Empire) BCBS timely filing",
            "Commercial professional claims within 120 days of DOS; Medicare Advantage within 90 days.",
            "$156,746 of the BCBS Pending Chart is 2023–2024 DOS.",
            "Recoverable only where the original claim was filed on time. Confirm original submission dates before further appeals."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "7",
            "Anthem Medicare-linked hearing benefits",
            "Most Anthem group retiree plans require hearing aids through their vendor (TruHearing from 1/1/2026).",
            "JLJ-prefix members (e.g., Valdez, Bose) billed directly; one auth is under another NPI.",
            "Verify plan type. If the benefit is vendor-managed, follow the vendor protocol instead of billing Anthem."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "8",
            "NY Medicaid and Medicaid managed care",
            "Hearing aids paid at acquisition cost by invoice showing brand, model and serial number; dispensing fee payable only after dispensing and includes a one-month battery supply; FFS prior approval (18 NYCRR 505.31).",
            "Emblem invoice requests; $56,346 of partial payments disputed; V5266 batteries billed at every fitting.",
            "Invoice requests are valid. Partial payments are likely correct at acquisition cost; the balance is contractual and cannot be billed to Medicaid members. Confirm plan type first."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "9",
            "EmblemHealth timely filing",
            "Participating: 120 days from DOS; secondary: 120 days from the primary EOB; overturned late-filing appeals may be reduced up to 25%; participating providers may not bill the patient.",
            "Several appeals sent with proof of timely filing.",
            "Pursue only where proof of timely original submission exists."
          ]
        },
        {
          "kind": "row",
          "cells": [
            "10",
            "Hearing-aid date of service",
            "NY Medicaid pays the dispensing fee only after dispensing; Anthem's hearing-aid protocol requires a delivery receipt.",
            "Alvarez, Persaud and Ellison billed before the dispensing date; UHC upheld Ellison for missing proof of delivery.",
            "Confirms compliance risk #2. DOS must be the dispensing date, supported by a signed delivery receipt."
          ]
        },
        {
          "kind": "callout",
          "value": "To confirm before final adjustments",
          "detail": "The rendering provider's credential on each 69210 claim; each member's plan type (commercial, FEP, Medicare Advantage, supplement or Medicaid); and the original submission date of every 2023–2024 claim. Rules checked as of 9/29/2026.",
          "tone": "info"
        },
        {
          "kind": "heading",
          "value": "SOURCES"
        },
        {
          "kind": "links",
          "extra": [
            "CMS · Audiology services",
            "CMS · CR 12091 (AB modifier)",
            "AAO-HNS · Cerumen removal coding",
            "FEP 2025 Standard/Basic · Hearing aids",
            "Anthem NY · Commercial timely filing",
            "Anthem NY · Medicare Advantage providers"
          ],
          "href": "#"
        }
      ]
    },
    {
      "number": 11,
      "nav": "Findings",
      "eyebrow": "DETAILED FINDINGS · 1–4",
      "title": "Where the revenue is leaking",
      "blocks": [
        {
          "kind": "finding",
          "number": "1",
          "value": "BCBS hearing-aid claims are stalled on the Pending Chart",
          "detail": "47 BCBS lines worth **$223,085**; median 437 days on the chart, 29 items over a year. By DOS: $48,484 from 2023, $108,262 from 2024, $58,943 from 2025, $3,298 from 2026."
        },
        {
          "kind": "columns",
          "cells": [
            "Root cause",
            "Lines",
            "Amount ($)"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Procedure code not supported / insufficient records",
            "26",
            "138,360"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Other: non-covered, missing documents, referral, COB, pricing, recoupment",
            "6",
            "30,435"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Empire provider-rep escalation, no contact since Jan 2024",
            "5",
            "22,582"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Out-of-network (EPO / Exchange, no OON benefit)",
            "5",
            "22,254"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Authorization missing or under another NPI",
            "3",
            "5,476"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Timely filing",
            "2",
            "3,978"
          ]
        },
        {
          "kind": "text",
          "value": "Repeated \"code does not represent the service\" denials plus the SIU review point to a documentation and coding mismatch, not individual claim errors."
        },
        {
          "kind": "finding",
          "number": "2",
          "value": "Paid claims are not posted ($23,797)",
          "detail": "31 Healthfirst accounts ($19,422) are noted \"paid, EOB sent to office\" but carry full charges. BCBS paid Sandhu (acct 4129) in August 2025 and the check was cashed. Lorenz (acct 4130): $2,500 paid, not posted. Printing EOBs for the office overstates A/R and hides patient balances."
        },
        {
          "kind": "finding",
          "number": "3",
          "value": "Secondary claims were never billed",
          "detail": "Medicare crossover balances still flagged unbilled: Palmer (acct 4131, $4,188), Lorenz (acct 4130, $2,798), Keane (acct 4132, open since July 2024), and six small coinsurance balances."
        },
        {
          "kind": "finding",
          "number": "4",
          "value": "58 services were never billed",
          "detail": "Services from 1/12/26 to 9/22/26: 52 hearing aids, 5 exams, 1 combined, across 12 locations (FH 14, VS 9, BK 7, BB 6). 17 are over 60 days old and 11 over 90, past the 90-day windows of Medicaid and Medicare Advantage plans."
        }
      ]
    },
    {
      "number": 12,
      "nav": "Findings",
      "eyebrow": "DETAILED FINDINGS · 5–8",
      "title": "Process gaps behind the denials",
      "blocks": [
        {
          "kind": "finding",
          "number": "5",
          "value": "Hearing-aid claims go out without what payers require",
          "detail": "Charges for V5261 range from $2,000 to $6,990. Emblem priced one claim at $0 (Abbott), denied another on units (Fuller) and repeatedly asked for invoices already sent (Karim, Noel, Philpott). Ten Emblem, Healthcare Partners and SOMOS lines ($56,346) are at final follow-up after partial payment, which Medicaid pricing rules largely explain."
        },
        {
          "kind": "text",
          "value": "**Fix:** every hearing-aid claim carries the manufacturer invoice (brand, model, serial), dispensing form and signed proof of delivery at first submission."
        },
        {
          "kind": "finding",
          "number": "6",
          "value": "Front-end eligibility and authorization failures"
        },
        {
          "kind": "bullet",
          "value": "Out-of-network on EPO plans with no OON benefit (Kapoor, Lenz, Mendel, Marino)."
        },
        {
          "kind": "bullet",
          "value": "No hearing-aid benefit: Purcell ($7,438), assigned to patient but still in insurance A/R."
        },
        {
          "kind": "bullet",
          "value": "Missing referring provider or order (Ansel, Mackin)."
        },
        {
          "kind": "bullet",
          "value": "Wrong primary / COB (Peters, Torres, Baxter, Dawson, Leigh)."
        },
        {
          "kind": "bullet",
          "value": "Missing or misassigned authorization (A. Jordan, Valdez, Whitley); Railroad Medicare portal inactive."
        },
        {
          "kind": "finding",
          "number": "7",
          "value": "$534,952 written off since September 2024 with no reason codes"
        },
        {
          "kind": "columns",
          "cells": [
            "Service",
            "Entries",
            "Amount ($)"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Hearing aids",
            "110",
            "496,790"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Exams",
            "103",
            "35,462"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Cerumen removal",
            "20",
            "2,700"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Total",
            "233",
            "534,952"
          ]
        },
        {
          "kind": "text",
          "value": "Log errors: Evelyn Watts ($7,438) listed twice; Rosalie Ramos's exam and hearing-aid amounts swapped; one entry dated 2002; seven lines with no amount. Without reason codes, winnable denials cannot be told apart from true bad debt."
        },
        {
          "kind": "finding",
          "number": "8",
          "value": "Follow-up is active but not closing",
          "detail": "46 accounts were last billed in one batch on 6/16/2025 with no rebill or appeal since. Records were re-uploaded without tracking references (Mirza, fourth attempt; Mehta). Pending Chart items depend on office responses that are not coming back."
        }
      ]
    },
    {
      "number": 13,
      "nav": "Recovery & action plan",
      "eyebrow": "RECOVERY OUTLOOK",
      "title": "The biggest opportunity is billing what was never billed",
      "blocks": [
        {
          "kind": "columns",
          "cells": [
            "Bucket",
            "Estimate ($)",
            "Basis"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Unbilled services",
            "125,000–380,000 in charges",
            "Collections well below charges: Medicaid pays invoice cost, FEP caps at $2,500, 11 items past 90-day windows"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Active A/R recoverable with work",
            "40,000–70,000",
            "2025–26 commercial claims with corrected DOS and complete packets; secondaries; Emblem invoice resubmissions"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Paid, not posted",
            "~23,800",
            "Posting only: cash received, A/R overstated"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Move to patient responsibility",
            "~15,900",
            "FEP amounts above the cap (~$8,500 incl. Lorenz); Purcell non-covered ($7,438)"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Likely contractual adjustment",
            "~56,000",
            "Medicaid managed care hearing-aid partial payments at invoice cost; confirm plan type"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Likely unrecoverable",
            "150,000+",
            "2023–24 BCBS past Anthem's 120-day limit; upheld appeals"
          ]
        },
        {
          "kind": "heading",
          "value": "Action plan"
        },
        {
          "kind": "action",
          "value": "First two weeks",
          "extra": [
            "Resubmit Alvarez (acct 4101) with DOS 6/1/26 by 9/29/26",
            "Respond to the Empire SIU review",
            "Hold claims billed before dispensing; start look-back",
            "Void duplicate primaries (Tenzin, Joseph)",
            "Bill the 58 missing services",
            "Post paid claims; move FEP excess and Purcell to patients",
            "Confirm plan type on every open hearing-aid account"
          ]
        },
        {
          "kind": "action",
          "value": "Within 30 days",
          "extra": [
            "Enroll in ERA/EFT and auto-post payments",
            "Bill all open secondary claims",
            "Call the Empire provider rep on 5 escalated accounts",
            "Clear the Pending Chart with the office in one session",
            "Reactivate the Railroad Medicare portal"
          ]
        },
        {
          "kind": "action",
          "value": "Within 60–90 days",
          "extra": [
            "Hearing-aid claim packet on every submission",
            "One fee schedule per code and technology level",
            "Verify network, benefit, auth and referral before fitting",
            "Reason codes and approval on every write-off; hardship policy",
            "Review exam documentation for test necessity"
          ]
        }
      ]
    },
    {
      "number": 14,
      "nav": "Recommendations",
      "eyebrow": "RECOMMENDATIONS · PRACTICE OWNER",
      "title": "What the owner needs to do",
      "blocks": [
        {
          "kind": "text",
          "value": "Hearing-care revenue is device-driven: plan allowances and frequency limits, invoice-cost Medicaid pricing, Medicare's exclusion, hearing-benefit vendors and 45-day trial returns. The owner sets the rules that make the process device-centric."
        },
        {
          "kind": "recommendation",
          "number": "1",
          "value": "Personally own the Empire SIU review",
          "detail": "Engage healthcare counsel or a compliance advisor before responding; approve correction of every claim billed before dispensing. Medicare and Medicaid overpayments must be returned within 60 days of identification.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "2",
          "value": "Name one accountable revenue-cycle owner",
          "detail": "Give the practice manager written authority over front desk, charge entry and billing handoffs.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "3",
          "value": "Approve a written write-off policy",
          "detail": "Reason code on every write-off; owner sign-off on any hearing aid or balance over $500.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "4",
          "value": "Adopt a financial-hardship policy",
          "detail": "No routine waivers of deductibles or coinsurance; waive only with documented hardship.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "5",
          "value": "Decide your payer and pricing strategy",
          "detail": "Review hearing-aid terms in Empire, Emblem, Healthfirst and managed Medicaid contracts; one fee schedule per code and technology tier; decide on vendor networks (e.g., TruHearing) and an OON policy.",
          "timing": "90 days"
        },
        {
          "kind": "recommendation",
          "number": "6",
          "value": "Review the scorecard every month",
          "detail": "Hold the team to the targets below, starting from today's 26/100.",
          "timing": "Ongoing"
        },
        {
          "kind": "heading",
          "value": "Targets to hold the team to"
        },
        {
          "kind": "columns",
          "cells": [
            "Metric",
            "Today",
            "90 days",
            "6 months"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "A/R over 90 days",
            "96%",
            "Under 40%",
            "Under 15%"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Unbilled services older than 7 days",
            "58",
            "0",
            "0"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Paid but unposted",
            "~$23,800",
            "$0",
            "$0"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Write-offs with reason code",
            "0%",
            "100%",
            "100%"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "Practice score",
            "26",
            "60",
            "85+"
          ]
        }
      ]
    },
    {
      "number": 15,
      "nav": "Recommendations",
      "eyebrow": "RECOMMENDATIONS · PRACTICE MANAGER",
      "title": "What the practice manager needs to do",
      "blocks": [
        {
          "kind": "text",
          "value": "Most of the losses in this audit start before a claim exists. The practice manager owns the handoffs that feed billing."
        },
        {
          "kind": "recommendation",
          "number": "1",
          "value": "Intake checklist before every hearing-aid fitting",
          "detail": "Plan type (commercial, FEP, Medicare Advantage, supplement, Medicaid, vendor-administered), network, hearing-aid allowance and frequency limit, prior approval, Medicare order, correct primary payer. Recorded before the device is ordered.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "2",
          "value": "Financial agreement signed before ordering devices",
          "detail": "Written estimate of plan allowance and patient share (FEP excess, non-covered, OON); collect the patient share at ordering.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "3",
          "value": "A complete dispensing-day packet, every time",
          "detail": "Signed, dated delivery receipt; invoice with brand, model and serial number; dispensing form; for Medicaid members, the 45-day trial rights statement and the end-of-trial confirmation of benefit.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "4",
          "value": "Charges entered within 24 hours of dispensing",
          "detail": "DOS is the dispensing date. Reconcile each location's dispensing log to billed claims daily; missing claims must be zero every Friday.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "5",
          "value": "Returns and exchanges reach billing the same day",
          "detail": "A trial-period return means a voided claim and payer refund; an exchange for another style means a new code.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "6",
          "value": "Answer billing questions within 3 business days",
          "detail": "Weekly 30-minute billing huddle and a tracked question log replace the Pending Chart.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "7",
          "value": "Own payer relationships and enrollment",
          "detail": "Empire rep and SIU correspondence log; reactivate the Railroad Medicare portal; correct rendering NPI on every authorization.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "8",
          "value": "Train staff on hearing-aid codes and styles",
          "detail": "How device style (BTE, RIC, ITE, ITC, CIC) and monaural vs. binaural map to the code billed.",
          "timing": "90 days"
        }
      ]
    },
    {
      "number": 16,
      "nav": "Recommendations",
      "eyebrow": "RECOMMENDATIONS · BILLING TEAM",
      "title": "What the billing team needs to do",
      "blocks": [
        {
          "kind": "text",
          "value": "The billing team is working hard; these changes make that work close accounts instead of repeating."
        },
        {
          "kind": "recommendation",
          "number": "1",
          "value": "Resubmit Alvarez (acct 4101)",
          "detail": "Corrected claim with DOS 6/1/26 before Anthem's 120-day window closes on 9/29/26.",
          "timing": "Today"
        },
        {
          "kind": "recommendation",
          "number": "2",
          "value": "Stop-and-hold on hearing-aid claims",
          "detail": "No claim without the packet. Code matches the invoiced device: V5257/V5261 (BTE), V5256/V5260 (ITE); RT/LT on monaural; V5241 or V5160 dispensing fee to match.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "3",
          "value": "Build payer rules into the claim scrubber",
          "detail": "FEP $2,500 cap and prior approval; NY Medicaid invoice cost, no separate batteries at fitting; Medicare: no hearing aids, order or AB, no 69210 by audiologists; Anthem 120/90 days; Emblem 120 days.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "4",
          "value": "Post every payment within 2 business days",
          "detail": "Clear Appendix B; move to ERA/EFT; stop printing EOBs for the office.",
          "timing": "Week 1"
        },
        {
          "kind": "recommendation",
          "number": "5",
          "value": "Work the A/R in this order",
          "detail": "Near filing limits first, then 2025–26 recoverables, secondaries, patient transfers, confirmed contractual adjustments, and coded write-offs for 2023–24.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "6",
          "value": "Log every touch with a reference number",
          "detail": "Call reference, upload ID and appeal deadline on each account; escalate after two failed attempts.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "7",
          "value": "Keep a denial log by root cause",
          "detail": "Code every denial by cause and report the top three to the practice manager weekly.",
          "timing": "30 days"
        },
        {
          "kind": "recommendation",
          "number": "8",
          "value": "Report monthly KPIs",
          "detail": "Denial rate, clean claim rate, days in A/R, net collection rate, A/R over 90 days and write-offs by reason, against page 4's benchmarks.",
          "timing": "Ongoing"
        }
      ]
    },
    {
      "number": 17,
      "nav": "Our approach",
      "eyebrow": "OUR APPROACH",
      "title": "How UControl Billing would take this on",
      "blocks": [
        {
          "kind": "text",
          "value": "We would run the compliance look-back first, then clear the unbilled backlog and posting gap, and work recoverable A/R with payer-specific appeal packets."
        },
        {
          "kind": "approach",
          "value": "Compliance look-back",
          "detail": "Billed DOS vs. dispensing date on every hearing-aid claim; SIU response package; 69210 and exam-necessity review."
        },
        {
          "kind": "approach",
          "value": "Charge capture",
          "detail": "Bill the 58 missing services oldest-first and reconcile daily so nothing leaves the office unbilled."
        },
        {
          "kind": "approach",
          "value": "Payment posting",
          "detail": "ERA/EFT enrollment and auto-posting, so paid claims leave A/R the week they pay."
        },
        {
          "kind": "approach",
          "value": "Denial management",
          "detail": "Root-cause every denial and fix the rule upstream, starting with the hearing-aid claim packet."
        },
        {
          "kind": "approach",
          "value": "Eligibility and authorization",
          "detail": "Plan type, network, hearing-aid benefit, prior approval and referral checked before every fitting."
        },
        {
          "kind": "approach",
          "value": "Reporting",
          "detail": "Monthly denial rate, days in A/R and write-offs by reason, readable in five minutes."
        },
        {
          "kind": "stat",
          "value": "2019",
          "detail": "Serving practices since, from Brentwood, NY",
          "tone": "navy"
        },
        {
          "kind": "stat",
          "value": "50 states",
          "detail": "Providers served nationwide",
          "tone": "navy"
        },
        {
          "kind": "stat",
          "value": "HIPAA",
          "detail": "ISO 27001 · ISO 9001 · AAPC-certified coders",
          "tone": "navy"
        },
        {
          "kind": "cta",
          "value": "Next step: a 30-minute review of these findings",
          "detail": "We will walk through the claim-level appendix and agree on the first two weeks.",
          "extra": [
            "(631) 652-3106",
            "info@ucontrolbilling.com",
            "ucontrolbilling.com",
            "Book the review call"
          ]
        }
      ]
    },
    {
      "number": 18,
      "nav": "Appendix",
      "eyebrow": "APPENDIX",
      "title": "A. BCBS Pending Chart, claim by claim (1/3)",
      "blocks": [
        {
          "kind": "text",
          "value": "45 listed lines, $215,339. Amounts are billed charges from the supplied claim list. FEP = BCBS Federal Employee Program. The source report cites 47 lines and $223,085; two additional lines totaling $7,746 were not supplied here."
        },
        {
          "kind": "columns",
          "cells": [
            "Acct",
            "Patient",
            "DOS",
            "Amount ($)",
            "Category",
            "Issue",
            "Plan / rule verdict"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5001",
            "Barrett, Rosa",
            "12/06/24",
            "7,288",
            "Coding / records",
            "Dispute denied as miscoding",
            "Anthem commercial or BlueCard. Valid until invoice, dispensing form and device model support V5261. Low recovery"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5002",
            "Briggs, Arthur",
            "12/04/24",
            "6,890",
            "Coding / records",
            "Corrected claim requested (billed V5260)",
            "V5260 is in-the-ear; if the invoice shows another style, a corrected claim is the fix. Moderate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5003",
            "Clarke, Jon",
            "04/25/23",
            "2,948",
            "Rep escalation",
            "Contact Empire provider rep",
            "FEP: cap $2,500. 2023 DOS past filing limits. Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5004",
            "Cole, Nathan",
            "11/07/24",
            "2,798",
            "Coding / records",
            "Additional records requested",
            "FEP: cap $2,500 ($298 to patient); prior approval required"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5005",
            "Duarte, Carlos",
            "01/15/25",
            "7,288",
            "Coding / records",
            "Invalid code per documentation",
            "Valid. Corrected claim if device style differs from V5261. Moderate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5006",
            "Dunn, Will",
            "05/16/23",
            "2,900",
            "Rep escalation",
            "Contact Empire provider rep",
            "FEP: cap $2,500. 2023 DOS. Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5007",
            "Duval, Roselle",
            "12/04/24",
            "2,798",
            "Coding / records",
            "Insufficient documentation",
            "FEP: cap $2,500 ($298 to patient); prior approval required. Low"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5008",
            "Fiske, Matt",
            "06/24/25",
            "3,998",
            "Coding / records",
            "Records do not document services",
            "Valid until records show fitting and signed delivery. Moderate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5009",
            "Fontaine, Mike",
            "05/01/24",
            "7,188",
            "Coding / records",
            "Attachment insufficient",
            "Upheld after review. Low"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4122",
            "Valdez, Maria",
            "09/25/25",
            "280",
            "Authorization",
            "Auth under another NPI",
            "Medicare-linked Anthem (JLJ). Check vendor; correct NPI on auth"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5010",
            "Jacobs, Sabrina",
            "04/10/23",
            "7,338",
            "Rep escalation",
            "Contact Empire provider rep",
            "2023 DOS past Anthem's 120-day limit. Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5011",
            "Jaffer, Ron",
            "02/16/23",
            "280",
            "Timely filing",
            "Appeal upheld as untimely",
            "Anthem's 180-day dispute limit applied. Write off"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5012",
            "Janes, Cindy",
            "05/01/25",
            "5,298",
            "Coding / records",
            "Code does not represent service",
            "Valid. Corrected claim if device style differs. Moderate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4116",
            "Jordan, Allan",
            "01/12/24",
            "2,798",
            "Authorization",
            "No auth obtained",
            "FEP requires prior approval. Unlikely to be overturned. Low"
          ]
        }
      ]
    },
    {
      "number": 19,
      "nav": "Appendix",
      "eyebrow": "APPENDIX",
      "title": "A. BCBS Pending Chart, claim by claim (2/3)",
      "blocks": [
        {
          "kind": "columns",
          "cells": [
            "Acct",
            "Patient",
            "DOS",
            "Amount ($)",
            "Category",
            "Issue",
            "Plan / rule verdict"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5013",
            "Kidd, Denise",
            "12/20/24",
            "7,288",
            "Coding / records",
            "Miscoding after records review",
            "Valid until records match the code. Low to moderate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4112",
            "Kapoor, Chetan",
            "08/07/24",
            "280",
            "Out-of-network",
            "EPO, no OON benefit (exam)",
            "Valid. Patient balance only with signed financial responsibility"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4112",
            "Kapoor, Chetan",
            "08/07/24",
            "7,188",
            "Out-of-network",
            "EPO, no OON benefit (HA)",
            "Valid. Same as above"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4119",
            "Leigh, Gary",
            "06/27/24",
            "2,678",
            "Other (COB)",
            "Primary EOB requested; dispute filed",
            "Recoverable if eligibility shows no other coverage. Moderate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4113",
            "Lenz, Chris",
            "12/14/23",
            "7,618",
            "Out-of-network",
            "OON appeal denied",
            "Valid. Unrecoverable from plan"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5014",
            "Lyman, Robyn",
            "09/27/24",
            "7,288",
            "Coding / records",
            "Additional info; SIU investigator",
            "Handle through SIU contact, not routine appeals"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4101",
            "Alvarez, Ramon",
            "03/12/26",
            "3,298",
            "Coding / records",
            "Billed DOS differs from dispensing",
            "URGENT: correct DOS to 6/1/26; Anthem's 120-day window ends 9/29/26   (render this verdict in bold rust)"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4138",
            "Mackin, Adam",
            "08/17/23",
            "2,500",
            "Other (referral)",
            "Referring provider order needed",
            "FEP, 2023 DOS. Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5015",
            "Mancini, Rob",
            "03/31/23",
            "6,338",
            "Coding / records",
            "Records insufficient; prepayment review",
            "2023 DOS under SIU review. Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5016",
            "Marks, Jay",
            "05/08/23",
            "2,398",
            "Coding / records",
            "Appeal upheld",
            "Final. Write off"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5017",
            "Marin, Nelly",
            "06/11/24",
            "7,288",
            "Coding / records",
            "Final appeal denied",
            "Appeals exhausted; external review only if records clearly support code"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5018",
            "Medina, Bryan",
            "10/10/24",
            "3,298",
            "Coding / records",
            "Complete records needed",
            "Moderate with complete packet, if filing limits allow"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4115",
            "Marino, Ralph",
            "05/23/23",
            "280",
            "Out-of-network",
            "OON, auth required",
            "Valid. Write off"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4139",
            "McDonald, Rob",
            "03/20/24",
            "3,948",
            "Coding / records",
            "Miscoding; SIU prepayment notice",
            "FEP: cap $2,500 ($1,448 to patient). Handle through SIU"
          ]
        }
      ]
    },
    {
      "number": 20,
      "nav": "Appendix",
      "eyebrow": "APPENDIX",
      "title": "A. BCBS Pending Chart, claim by claim (3/3)",
      "blocks": [
        {
          "kind": "columns",
          "cells": [
            "Acct",
            "Patient",
            "DOS",
            "Amount ($)",
            "Category",
            "Issue",
            "Plan / rule verdict"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5019",
            "Michaels, Mike",
            "11/19/24",
            "7,188",
            "Coding / records",
            "Routed for external review",
            "Await external review outcome"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "n/a",
            "Mendel, Oren",
            "01/23/24",
            "6,888",
            "Out-of-network",
            "OON; not in current aging",
            "Valid. Confirm whether already written off"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5020",
            "Montero, Juan",
            "02/24/25",
            "7,188",
            "Other (pricing)",
            "Zero-priced; under VNSNY in aging",
            "BlueCard home plan priced $0. Dispute with invoice; move to BCBS"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5021",
            "Moreau, Daniel",
            "03/25/25",
            "7,288",
            "Coding / records",
            "Invalid code per documentation",
            "Valid until corrected claim or records. Moderate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5022",
            "Mullen, Diane",
            "06/14/23",
            "5,298",
            "Rep escalation",
            "Contact Empire provider rep",
            "FEP: cap $2,500. 2023 DOS. Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5023",
            "O'Hara, Sam",
            "04/23/24",
            "7,288",
            "Coding / records",
            "Records insufficient; prepayment review",
            "Handle through SIU. Low"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4108",
            "Pearson, Nora",
            "12/06/23",
            "3,698",
            "Coding / records",
            "Carried under Medicare",
            "Medicare excludes HA; bill BCBS (GY denial if secondary). Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4121",
            "Purcell, Michael",
            "06/05/24",
            "7,438",
            "Other (benefit)",
            "Non-covered",
            "Plan assigned to patient. Move to patient A/R"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4125",
            "Serrano, Rosemary",
            "05/20/25",
            "3,743",
            "Other (documents)",
            "Dispensing form and invoice needed",
            "Only if original claim was timely; get documents now"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5024",
            "Selby, Harry",
            "01/17/24",
            "3,698",
            "Timely filing",
            "Denied as untimely",
            "Only with proof of timely original submission"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4102",
            "Persaud, Diane",
            "11/04/25",
            "7,288",
            "Coding / records",
            "Billed DOS differs from dispensing",
            "DOS must be 3/24/26; 120-day window passed. Request corrected-claim reconsideration"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5025",
            "Tremont, Liz",
            "04/18/23",
            "4,098",
            "Rep escalation",
            "Contact Empire provider rep",
            "FEP: cap $2,500. 2023 DOS. Likely unrecoverable"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5026",
            "Tress, Jarek",
            "09/08/25",
            "4,188",
            "Coding / records",
            "Code not valid; more records",
            "Moderate with records matching the code"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5027",
            "Tribble, Nati",
            "05/22/24",
            "2,798",
            "Coding / records",
            "Insufficient documentation",
            "FEP: cap $2,500 ($298 to patient). Low"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4124",
            "Whitley, Brian",
            "03/01/25",
            "2,398",
            "Authorization",
            "Awaiting auth approval",
            "Filed to Anthem's Medicaid claims address: likely Medicaid rules apply. Verify plan"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5028",
            "Wilkes, Errol",
            "04/11/24",
            "6,188",
            "Coding / records",
            "Invalid code; upheld",
            "Final. Low"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5029",
            "Woodard, Mike",
            "11/03/23",
            "6,888",
            "Other (recoupment)",
            "Overturned; $298 recouped",
            "Recoupment valid. No further recovery expected"
          ]
        }
      ]
    },
    {
      "number": 21,
      "nav": "Appendix",
      "eyebrow": "APPENDIX",
      "title": "B. Paid, not posted ($23,797)",
      "blocks": [
        {
          "kind": "columns",
          "cells": [
            "Acct",
            "Patient",
            "Payer",
            "Balance ($)",
            "Note"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4130",
            "Lorenz, Carl",
            "BCBS (secondary)",
            "2,798",
            "Paid $2,500"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5101",
            "Pisano, Melissa",
            "Healthfirst",
            "4,798",
            "Paid"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5102",
            "Rivers, Ramiro",
            "Healthfirst",
            "2,398",
            "Paid"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5103",
            "Seeram, Sookdai",
            "Healthfirst",
            "2,398",
            "Paid"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5104",
            "Soto, Norma",
            "Healthfirst",
            "2,398",
            "Paid"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5105",
            "Quintero, Felix",
            "Healthfirst",
            "150",
            "Paid"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "26 accts*",
            "Exam accounts",
            "Healthfirst",
            "7,280",
            "Paid; $280 each"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4129",
            "Sandhu, Bernadette",
            "BCBS (on Healthfirst)",
            "280",
            "Paid 8/12/25, check cashed"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5106",
            "Durand, Mayra",
            "Hamaspik",
            "280",
            "Paid $130.07 on 7/24/26"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5107",
            "Espinal, Maria",
            "Hamaspik",
            "280",
            "Paid $120.17 on 7/24/26"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5108",
            "Phelps, Shurdine",
            "Hamaspik",
            "280",
            "Paid $120.17 on 3/6/26"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5109",
            "Agostini, Alessandro",
            "Aetna",
            "280",
            "$76.03 issued 7/1/26; trace"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5110",
            "Falco, Gina",
            "VNSNY",
            "150",
            "Paid $30"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5111",
            "Riordan, Carol",
            "Emblem (secondary)",
            "26.54",
            "Paid"
          ]
        },
        {
          "kind": "text",
          "value": "*26 Healthfirst exam accounts: 6001, 6002, 6003, 6004, 6005, 6006, 6007, 6008, 6009, 6010, 6011, 6012, 6013, 6014, 6015, 6016, 6017, 6018, 6019, 6020, 6021, 6022, 6023, 6024, 6025, 6026."
        },
        {
          "kind": "heading",
          "value": "C. Other referenced accounts (1/3)"
        },
        {
          "kind": "columns",
          "cells": [
            "Acct",
            "Patient",
            "Payer",
            "DOS",
            "Amount ($)",
            "Issue / next step"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4104",
            "Tenzin, Lhamo",
            "BCBS and UHC Community",
            "06/01/26",
            "2,398 each",
            "Billed to two primaries; void duplicate"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4105",
            "Joseph, Marlene",
            "BCBS (two IDs)",
            "03/14/25",
            "280 each",
            "Duplicate entries; timely-filing appeal"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4103",
            "Ellison, Dara",
            "UHC Community",
            "08/21/24",
            "2,398",
            "DOS differs from dispensing; no proof of delivery"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4106",
            "Lombardi, Nick",
            "Medicare",
            "04/08/26",
            "150",
            "69210 denied, provider not eligible"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4110",
            "Baxter, Gordon",
            "Medicare / Healthfirst",
            "10/30/25",
            "150",
            "69210; COB shows another primary"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4107",
            "Harper, Tess",
            "Railroad Medicare",
            "05/01/26",
            "3,498",
            "HA under Medicare; portal inactive"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4111",
            "Cruz, Magda",
            "Emblem GHI",
            "06/03/26",
            "26.54",
            "Medicare deductible write-off request"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4131",
            "Palmer, Sherry",
            "BCBS (secondary)",
            "06/16/26",
            "4,188",
            "Flagged unbilled; received by BCBS 8/15"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4132",
            "Keane, Jeff",
            "BCBS (secondary)",
            "07/17/24",
            "26.44",
            "Secondary unbilled since 2024"
          ]
        }
      ]
    },
    {
      "number": 22,
      "nav": "Appendix",
      "eyebrow": "APPENDIX",
      "title": "C. Other referenced accounts (2/3)",
      "blocks": [
        {
          "kind": "columns",
          "cells": [
            "Acct",
            "Patient",
            "Payer",
            "DOS",
            "Amount ($)",
            "Issue / next step"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5201",
            "Collins, Hector",
            "Healthfirst",
            "06/30/26",
            "280",
            "$180.26 to deductible; bill patient"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4133",
            "Abbott, Mitch",
            "Emblem",
            "04/14/26",
            "2,628",
            "Priced $0 under contract; reprocessing"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4134",
            "Fuller, Sharon",
            "Emblem",
            "06/24/26",
            "7,288",
            "Denied on units; reprocessing"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4135",
            "Karim, Sohail",
            "Emblem",
            "05/27/26",
            "3,798",
            "Invoice requested (valid)"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4136",
            "Noel, Suzette",
            "Emblem",
            "04/13/26",
            "7,288",
            "Invoice requested again; escalated"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4137",
            "Philpott, Anaya",
            "Emblem",
            "04/02/26",
            "3,683",
            "Invoice requested again; escalated"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4126",
            "Guerra, Grazia",
            "Emblem",
            "06/16/26",
            "7,288",
            "Invoice needed from office"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5202",
            "Holden, Lela",
            "Emblem",
            "06/29/26",
            "798",
            "Partial pay; replacement too early"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5203",
            "Kaur, Ram",
            "Emblem",
            "04/01/24",
            "6,990",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5204",
            "Paz, Catalina",
            "Emblem",
            "09/22/25",
            "6,990",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5205",
            "Pinkett, Juanita",
            "Emblem",
            "10/14/24",
            "4,800",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5206",
            "Hunt, Cephas",
            "Emblem GHI",
            "08/09/24",
            "2,298",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5207",
            "Akram, Farah",
            "Healthcare Partners",
            "08/14/25",
            "6,990",
            "Partial pay; likely contractual"
          ]
        }
      ]
    },
    {
      "number": 23,
      "nav": "Appendix",
      "eyebrow": "APPENDIX",
      "title": "C. Other referenced accounts (3/3)",
      "blocks": [
        {
          "kind": "columns",
          "cells": [
            "Acct",
            "Patient",
            "Payer",
            "DOS",
            "Amount ($)",
            "Issue / next step"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5208",
            "Gaffar, Hajara",
            "Healthcare Partners",
            "07/26/24",
            "6,890",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5209",
            "Jamal, Imtiaz",
            "Healthcare Partners",
            "01/02/26",
            "6,990",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5210",
            "Aktar, Nasreen",
            "SOMOS Emblem",
            "08/29/25",
            "7,188",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5211",
            "Mejia, Carla",
            "SOMOS Emblem",
            "02/10/25",
            "220",
            "Final follow-up"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "5212",
            "Sethi, Harish",
            "SOMOS Emblem",
            "08/12/24",
            "6,990",
            "Partial pay; likely contractual"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4117",
            "Peters, Sheila",
            "Emblem",
            "06/11/26",
            "220",
            "Another primary on file; contact patient"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "n/a",
            "Torres, Dom",
            "Medicare",
            "08/26/26",
            "280",
            "Medicare not primary; get primary info"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "n/a",
            "Ansel, Marta",
            "Medicare",
            "08/26/26",
            "220",
            "No referring provider (valid denial)"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4120",
            "Dawson, Hy",
            "UHC Community",
            "04/24/26, 05/19/26",
            "2,678",
            "COB cleared; reprocessing"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4127",
            "Mirza, Enayat",
            "BCBS",
            "11/25/25",
            "7,188",
            "Records uploaded 4 times, no reference"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4128",
            "Mehta, Rakesh",
            "BCBS",
            "07/16/25",
            "7,288",
            "Records re-uploaded, no reference"
          ]
        },
        {
          "kind": "row",
          "cells": [
            "4123",
            "Bose, Sanjit",
            "BCBS",
            "02/03/26",
            "1,783",
            "Corrected claim with new code sent 9/17/26"
          ]
        },
        {
          "kind": "callout",
          "value": "Rule check on table C",
          "detail": "The ten partial-payment lines at Emblem, Healthcare Partners and SOMOS ($56,346) are likely paid correctly at invoice cost under NY Medicaid rules if the members are on Medicaid managed care; adjust them off once plan type is confirmed. Emblem's invoice requests are valid and need brand, model and serial number. Batteries (V5266) billed at the fitting are generally not separately payable by Medicaid because the dispensing fee includes a one-month supply.",
          "tone": "info"
        }
      ]
    }
  ]
};
