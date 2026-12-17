export type RcmBlock = {
  kind: string;
  value?: string;
  detail?: string;
  tone?: string;
  extra?: string[];
  cells?: string[];
  /** columns: fixed fractions of the table width (sum 1), same on every page. */
  widths?: number[];
  /** row: optional smaller secondary text under the matching cell (null = none). */
  details?: (string | null)[];
  number?: string;
  timing?: string;
  href?: string;
  score?: number;
  items?: { label?: string; text?: string; value?: number }[];
};
export type RcmAuditReport = {
  template: "rcm_ar_audit";
  practiceName: string;
  practiceShort: string;
  brandName: string;
  specialtyLine: string;
  headerBrand: string;
  tagline: string;
  reportDate: string;
  footer: string;
  reportTitle: string;
  banner: string;
  pdfName: string;
  pages: { number: number; nav: string; eyebrow: string; title: string; blocks: RcmBlock[] }[];
};

type ClaimRow = {
  account: string;
  patient: string;
  dos: string;
  amount: number;
  payer: string;
  category: string;
  issue: string;
  verdict: string;
};
type PaidRow = { account: string; patient: string; payer: string; balance: number; paid: number };

const SEED = 764213;
let state = SEED;
const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 4294967296;
const pick = <T>(values: readonly T[]) => values[Math.floor(random() * values.length)] ?? values[0];
const usd = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
const cellMoney = (value: number) => Math.round(value).toLocaleString("en-US");
const pct = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;
const table = (headers: string[], rows: string[][]): RcmBlock[] => [
  { kind: "columns", cells: headers },
  ...rows.map((cells) => ({ kind: "row", cells })),
];
const sum = <T>(rows: T[], get: (row: T) => number) =>
  rows.reduce((total, row) => total + get(row), 0);

const surnames = [
  "Cloudmere",
  "Brightwell",
  "Foxhaven",
  "Starlingford",
  "Mossbridge",
  "Silverpine",
  "Rainwick",
  "Cloverstone",
  "Fairharbor",
  "Sunmeadow",
  "Oakenshire",
  "Bluewillow",
  "Riverglass",
  "Meadowspire",
  "Wintermere",
  "Lakebriar",
  "Hearthstone",
  "Dawnridge",
  "Wildfern",
  "Skylarkson",
  "Brookvale",
  "Amberfield",
  "Pinecrest",
  "Rosehaven",
  "Clearbrook",
  "Windmere",
  "Mapleford",
  "Sparrowhill",
  "Cedarvale",
  "Honeybrook",
  "Northcove",
  "Elmharbor",
  "Brightshore",
  "Mistwood",
  "Goldmere",
  "Springvale",
  "Ravenbrook",
  "Lighthouse",
] as const;
const givenNames = [
  "Ari",
  "Bea",
  "Cleo",
  "Dev",
  "Eli",
  "Faye",
  "Gio",
  "Hope",
  "Ira",
  "Juno",
  "Kit",
  "Lumi",
  "Mika",
  "Nico",
  "Opal",
  "Pax",
  "Remy",
  "Sol",
  "Tess",
] as const;
const payers = ["BCBS FEP", "Healthfirst", "Aetna", "UnitedHealthcare", "EmblemHealth"] as const;
const categories = [
  "Coding / records",
  "Prior authorization",
  "Timely filing",
  "Benefit limit",
  "Coordination of benefits",
] as const;
const issues: Record<string, string[]> = {
  "Coding / records": [
    "Device style does not match V-code",
    "Invoice and delivery record requested",
    "Records do not support billed device",
  ],
  "Prior authorization": [
    "Authorization not found",
    "Authorization linked to a different rendering NPI",
  ],
  "Timely filing": [
    "Original submission date not documented",
    "Appeal received after plan deadline",
  ],
  "Benefit limit": [
    "Charge exceeds the plan allowance",
    "Frequency limit requires benefit-history review",
  ],
  "Coordination of benefits": [
    "Primary payer sequence needs correction",
    "Other coverage must be verified",
  ],
};
const verdicts: Record<string, string> = {
  "Coding / records":
    "Resubmit only with invoice, matching device style, and signed proof of delivery.",
  "Prior authorization":
    "Confirm the approval number before appeal; do not rebill without authorization evidence.",
  "Timely filing": "Appeal only with proof that the original claim was submitted on time.",
  "Benefit limit":
    "BCBS FEP plan cap is $2,500 per member every 5 years; transfer only verified excess.",
  "Coordination of benefits":
    "Correct payer order, void duplicates, and retain the eligibility response.",
};

function randomDate(index: number) {
  const start = Date.UTC(2024, 0, 1);
  const end = Date.UTC(2026, 8, 20);
  const date = new Date(start + Math.floor(random() * (end - start)) + index * 9973);
  return `${String(date.getUTCMonth() + 1).padStart(2, "0")}/${String(date.getUTCDate()).padStart(2, "0")}/${date.getUTCFullYear()}`;
}

const claimRows: ClaimRow[] = Array.from({ length: 38 }, (_, index) => {
  const category = categories[index % categories.length] ?? categories[0];
  const amount = 900 + Math.floor(random() * 6601);
  return {
    account: `HL${String(41001 + index).padStart(5, "0")}`,
    patient: `${surnames[index]}, ${givenNames[index % givenNames.length]}`,
    dos: randomDate(index),
    amount,
    payer: payers[(index * 3 + 1) % payers.length] ?? payers[0],
    category,
    issue: pick(issues[category] ?? ["Claim needs review"]),
    verdict: verdicts[category] ?? "Review the claim record before resubmission.",
  };
});

const paidRows: PaidRow[] = [
  {
    account: "HL42011",
    patient: "Mooncrest, Ada",
    payer: "Healthfirst",
    balance: 4821,
    paid: 3012,
  },
  {
    account: "HL42012",
    patient: "Glowridge, Ben",
    payer: "EmblemHealth",
    balance: 3674,
    paid: 2240,
  },
  { account: "HL42013", patient: "Orchardmist, Cy", payer: "Aetna", balance: 5193, paid: 3950 },
  {
    account: "HL42014",
    patient: "Seabright, Dot",
    payer: "UnitedHealthcare",
    balance: 2986,
    paid: 1810,
  },
  { account: "HL42015", patient: "Greenstar, Eve", payer: "BCBS FEP", balance: 6254, paid: 2500 },
];

const categorySummary = categories.map((category) => {
  const rows = claimRows.filter((row) => row.category === category);
  return { category, count: rows.length, total: sum(rows, (row) => row.amount) };
});
const pendingTotal = sum(claimRows, (row) => row.amount);
const paidNotPosted = sum(paidRows, (row) => row.paid);
const pendingByYear = [2024, 2025, 2026].map((year) => ({
  year,
  total: sum(
    claimRows.filter((row) => row.dos.endsWith(String(year))),
    (row) => row.amount,
  ),
}));

const arPayers = [
  {
    payer: "BCBS FEP",
    current: 21842,
    d31: 12754,
    d61: 16539,
    d91: 24487,
    old: 73826,
    issue: "Benefit-cap, authorization, and documentation review",
  },
  {
    payer: "Healthfirst",
    current: 17620,
    d31: 13608,
    d61: 11946,
    d91: 18611,
    old: 42193,
    issue: "Paid-not-posted and invoice requests",
  },
  {
    payer: "EmblemHealth",
    current: 12894,
    d31: 9842,
    d61: 12063,
    d91: 14618,
    old: 35774,
    issue: "Invoice pricing and filing documentation",
  },
  {
    payer: "Aetna",
    current: 10855,
    d31: 7981,
    d61: 9042,
    d91: 10986,
    old: 29418,
    issue: "Benefit verification and coding corrections",
  },
  {
    payer: "UnitedHealthcare",
    current: 9168,
    d31: 7320,
    d61: 8365,
    d91: 9627,
    old: 24834,
    issue: "Coordination of benefits and proof of delivery",
  },
];
const payerBalance = (row: (typeof arPayers)[number]) =>
  row.current + row.d31 + row.d61 + row.d91 + row.old;
const totalAr = sum(arPayers, payerBalance);
const arBuckets = {
  current: sum(arPayers, (row) => row.current),
  d31: sum(arPayers, (row) => row.d31),
  d61: sum(arPayers, (row) => row.d61),
  d91: sum(arPayers, (row) => row.d91),
  old: sum(arPayers, (row) => row.old),
};
const over90 = arBuckets.d91 + arBuckets.old;
const unbilled = [6320, 4185, 7094, 2867, 5512, 3946, 6718, 2259, 4863, 3184, 5927, 2468];
const unbilledTotal = sum(unbilled, (value) => value);
const recoverableLow = paidNotPosted + Math.round(unbilledTotal * 0.55) + Math.round(pendingTotal * 0.12);
const recoverableHigh = Math.round(unbilledTotal * 0.78 + paidNotPosted + pendingTotal * 0.22);
const score = 61;
const short = "HHC";
const practice = "Harborlight Hearing Center";
const place = "Springfield";

const appendixRows = (rows: ClaimRow[]) =>
  rows.map((row) => [
    row.account,
    row.patient,
    row.dos,
    cellMoney(row.amount),
    row.payer,
    row.category,
    row.issue,
    row.verdict,
  ]);
const pages: RcmAuditReport["pages"] = [];
const add = (nav: string, eyebrow: string, title: string, blocks: RcmBlock[]) =>
  pages.push({ number: pages.length + 1, nav, eyebrow, title, blocks });

add("Cover", "PRACTICE AUDIT REPORT", "Revenue Cycle & A/R Audit", [
  { kind: "stat", value: usd(totalAr), detail: "Insurance A/R reviewed", tone: "navy" },
  { kind: "stat", value: `${pct(over90, totalAr)}%`, detail: "of A/R over 90 days", tone: "rust" },
  { kind: "stat", value: usd(recoverableLow), detail: "Near-term recovery floor", tone: "blue" },
  { kind: "stat", value: `${score}/100`, detail: "Practice score (target 85+)", tone: "rust" },
  {
    kind: "info",
    items: [
      { label: "PRACTICE", text: `${practice}, ${place}` },
      { label: "DATA PERIOD", text: "January 2024 – September 2026" },
      {
        label: "SCOPE",
        text: `${claimRows.length} fictional claim lines plus a synthetic payer-level A/R aging.`,
      },
      { label: "PREPARED BY", text: "UControl Billing" },
    ],
  },
  {
    kind: "text",
    value:
      "Sample report. Every patient, account, date, payer balance, and dollar amount is fictional and generated independently for demonstration.",
  },
  { kind: "contact", value: "info@revcontrolai.com", detail: "ucontrolbilling.com" },
]);

add(
  "Bottom line",
  "THE BOTTOM LINE",
  "Harborlight has collectible work hidden inside aging and posting gaps",
  [
    {
      kind: "text",
      value: `The fictional aging contains **${usd(totalAr)}**. **${usd(over90)} (${pct(over90, totalAr)}%)** is over 90 days, while ${claimRows.length} sampled hearing-care lines worth **${usd(pendingTotal)}** need focused follow-up.`,
    },
    {
      kind: "stat",
      value: usd(pendingTotal),
      detail: `${claimRows.length} claim lines reviewed`,
      tone: "rust",
    },
    {
      kind: "stat",
      value: usd(paidNotPosted),
      detail: "payments found but not posted",
      tone: "navy",
    },
    {
      kind: "stat",
      value: usd(unbilledTotal),
      detail: `${unbilled.length} unbilled services`,
      tone: "blue",
    },
    { kind: "heading", value: "If nothing changes in the next 90 days" },
    {
      kind: "bullet",
      value:
        "Claims without timely-filing proof will continue moving outside payer appeal windows.",
    },
    {
      kind: "bullet",
      value: "Unposted payments will keep the aging overstated and hide true patient balances.",
    },
    {
      kind: "bullet",
      value:
        "Hearing-aid claims lacking invoices, device details, authorization, or delivery records will be reworked repeatedly.",
    },
    {
      kind: "callout",
      value: "The good news",
      detail: `The first recoverable layer is visible: ${usd(paidNotPosted)} can be posted, ${usd(unbilledTotal)} in charges can be submitted after verification, and recent claims can be corrected with complete documentation.`,
      tone: "info",
    },
  ],
);

add("Scorecard", "PRACTICE SCORECARD", `Practice score: ${score}/100. Target: 85+.`, [
  {
    kind: "score",
    value: String(score),
    detail: "out of 100",
    extra: [
      "AT RISK · GRADE D",
      "A fictional assessment across eight revenue-cycle functions, scored from the synthetic records in this sample.",
      "0–39 Critical   40–69 At risk   70–84 Stable   85–100 Best practice",
    ],
  },
  {
    kind: "scale",
    extra: [`Harborlight today: ${score}`, "90-day target: 74", "6-month target: 86"],
  },
  {
    kind: "scoreRow",
    value: "A/R aging health",
    detail: `${pct(over90, totalAr)}% of A/R over 90 days`,
    score: 4,
  },
  {
    kind: "scoreRow",
    value: "Documentation & coding",
    detail: `${categorySummary[0]?.count ?? 0} sampled lines need coding or record support`,
    score: 6,
  },
  {
    kind: "scoreRow",
    value: "Charge capture",
    detail: `${unbilled.length} synthetic services remain unbilled`,
    score: 6,
  },
  {
    kind: "scoreRow",
    value: "Eligibility & authorization",
    detail: "Benefit, authorization, and coordination gaps recur",
    score: 5,
  },
  {
    kind: "scoreRow",
    value: "Payment posting",
    detail: `${usd(paidNotPosted)} identified as paid but unposted`,
    score: 6,
  },
  {
    kind: "scoreRow",
    value: "Denial follow-up",
    detail: `${claimRows.length} sampled lines require resolution`,
    score: 5,
  },
  {
    kind: "scoreRow",
    value: "Payer-rule application",
    detail: "FEP cap and filing rules need front-end controls",
    score: 7,
  },
  {
    kind: "scoreRow",
    value: "Management controls",
    detail: "Owners and deadlines are defined in the action plan",
    score: 10,
  },
]);

add("Benchmarks", "INDUSTRY BENCHMARKS", "The aging mix is the clearest performance gap", [
  {
    kind: "text",
    value:
      "Benchmarks are shown for context. Metrics absent from the fictional files are labeled as data needed rather than estimated.",
  },
  ...table(
    ["Metric", "Harborlight", "Benchmark", "Gap", "Status"],
    [
      [
        "A/R over 90 days",
        `${pct(over90, totalAr)}%`,
        "Under 15%",
        `${pct(over90, totalAr) - 15} points above target`,
        "Critical",
      ],
      [
        "A/R over 120 days",
        `${pct(arBuckets.old, totalAr)}%`,
        "Under 5%",
        `${pct(arBuckets.old, totalAr) - 5} points above target`,
        "Critical",
      ],
      ["Paid but unposted", usd(paidNotPosted), "$0", "Posting backlog", "At risk"],
      [
        "Unbilled services older than 7 days",
        String(unbilled.length),
        "0",
        `${unbilled.length} open`,
        "At risk",
      ],
      ["Denial rate", "Not measurable", "Under 5%", "Complete remit file needed", "Data needed"],
      ["Clean claim rate", "Not measurable", "Above 95%", "Submission data needed", "Data needed"],
    ],
  ),
]);

add("Team gaps", "WHERE THE PROCESS BREAKS", "Each handoff needs one owner and one deadline", [
  {
    kind: "team",
    value: "Front desk & intake",
    detail:
      "Benefit, network, frequency limit, and prior authorization are not consistently verified before ordering.",
    extra: ["Build one payer-verification checklist for every hearing-aid order."],
  },
  {
    kind: "team",
    value: "Clinical team",
    detail:
      "Device style, invoice, and delivery evidence are not always complete when billing starts.",
    extra: ["Match the V-code to the device and sign the delivery record on the dispensing date."],
  },
  {
    kind: "team",
    value: "Billing & A/R",
    detail: `${claimRows.length} sampled lines worth ${usd(pendingTotal)} need categorized follow-up.`,
    extra: ["Work by filing deadline and record every confirmation number."],
  },
  {
    kind: "team",
    value: "Payment posting",
    detail: `${usd(paidNotPosted)} was paid but remains in the synthetic aging.`,
    extra: ["Post remits within two business days and reconcile deposits weekly."],
  },
  {
    kind: "team",
    value: "Practice management",
    detail: "Escalations, write-offs, and payer responses need documented decisions.",
    extra: ["Review a weekly exception list with named owners and due dates."],
  },
]);

add(
  "Executive summary",
  "EXECUTIVE SUMMARY",
  "Aging, documentation, and posting are the priority",
  [
    {
      kind: "text",
      value: `${practice} carries **${usd(totalAr)}** in fictional insurance A/R. **${usd(over90)}** is over 90 days, and **${usd(arBuckets.old)}** is over 120 days.`,
    },
    {
      kind: "stat",
      value: String(claimRows.length),
      detail: `sampled claim lines totaling ${usd(pendingTotal)}`,
      tone: "rust",
    },
    {
      kind: "stat",
      value: usd(unbilledTotal),
      detail: `${unbilled.length} unbilled services`,
      tone: "blue",
    },
    { kind: "stat", value: usd(paidNotPosted), detail: "paid but not posted", tone: "navy" },
    { kind: "heading", value: "What the rule review changes" },
    {
      kind: "bullet",
      value:
        "Original Medicare does not cover hearing aids; use GY only when a secondary payer needs a Medicare denial.",
    },
    {
      kind: "bullet",
      value:
        "BCBS FEP hearing-aid benefits are capped at **$2,500 per member every 5 years** in this plan rule; verified excess becomes patient responsibility.",
    },
    {
      kind: "bullet",
      value:
        "Prior-authorization denials should be appealed only when the approval and correct rendering provider can be documented.",
    },
    {
      kind: "bullet",
      value: "Timely-filing appeals require evidence of the original submission date.",
    },
    {
      kind: "callout",
      value: "Recovery range",
      detail: `The synthetic action plan identifies ${usd(recoverableLow)}–${usd(recoverableHigh)} in near-term posting, charge capture, and claim-correction opportunity.`,
      tone: "info",
    },
  ],
);

add("A/R snapshot", "A/R SNAPSHOT", "Older balances dominate the payer mix", [
  { kind: "text", value: `The five fictional payer rows total ${usd(totalAr)} exactly.` },
  {
    kind: "arBar",
    items: [
      {
        value: pct(arBuckets.current + arBuckets.d31, totalAr),
        label: `0–60 days: ${usd(arBuckets.current + arBuckets.d31)}`,
        text: `${pct(arBuckets.current + arBuckets.d31, totalAr)}%`,
      },
      {
        value: pct(arBuckets.d61, totalAr),
        label: `61–90 days: ${usd(arBuckets.d61)}`,
        text: `${pct(arBuckets.d61, totalAr)}%`,
      },
      {
        value: pct(arBuckets.d91, totalAr),
        label: `91–120 days: ${usd(arBuckets.d91)}`,
        text: `${pct(arBuckets.d91, totalAr)}%`,
      },
      {
        value: pct(arBuckets.old, totalAr),
        label: `120+ days: ${usd(arBuckets.old)}`,
        text: `${pct(arBuckets.old, totalAr)}%`,
      },
    ],
  },
  ...table(
    ["Payer", "Balance ($)", "120+ days ($)", "Main issue"],
    arPayers.map((row) => [row.payer, cellMoney(payerBalance(row)), cellMoney(row.old), row.issue]),
  ),
  {
    kind: "callout",
    value: "Reconciliation",
    detail: `${usd(arBuckets.current)} current + ${usd(arBuckets.d31)} at 31–60 + ${usd(arBuckets.d61)} at 61–90 + ${usd(arBuckets.d91)} at 91–120 + ${usd(arBuckets.old)} at 120+ = ${usd(totalAr)}.`,
    tone: "info",
  },
]);

add("Compliance risks", "COMPLIANCE RISKS", "Five risks need verification before rebilling", [
  {
    kind: "text",
    value:
      "These are fictional examples derived only from the generated claim rows; each would require chart and eligibility confirmation in a real audit.",
  },
  ...table(
    ["Severity", "Risk", "Evidence", "Recommended response"],
    [
      [
        "High",
        "Hearing-aid code may not match device style",
        `${categorySummary[0]?.count ?? 0} coding/record lines`,
        "Compare the invoice style to the V-code before correction.",
      ],
      [
        "High",
        "Authorization evidence missing",
        `${categorySummary[1]?.count ?? 0} prior-authorization lines`,
        "Confirm approval number, dates, and rendering NPI.",
      ],
      [
        "High",
        "Potential late filing",
        `${categorySummary[2]?.count ?? 0} timely-filing lines`,
        "Appeal only with original acceptance evidence.",
      ],
      [
        "Medium",
        "Benefit-cap transfer",
        `${categorySummary[3]?.count ?? 0} benefit-limit lines`,
        "Apply the real $2,500/5-year FEP rule and verify member history.",
      ],
      [
        "Medium",
        "Coordination of benefits",
        `${categorySummary[4]?.count ?? 0} COB lines`,
        "Confirm payer order before rebilling or refunding.",
      ],
    ],
  ),
]);

add(
  "Guideline review",
  "GUIDELINE REVIEW · RULES 1–5",
  "Hearing-care rules applied to the fictional sample",
  [
    ...table(
      ["#", "Rule area", "Governing rule", "What the sample shows", "Audit verdict"],
      [
        [
          "1",
          "Medicare hearing aids",
          "Original Medicare excludes hearing aids.",
          "No Medicare hearing-aid dollars are included in the recoverable estimate.",
          "Move to the correct payer or patient; GY only when a secondary requires denial.",
        ],
        [
          "2",
          "BCBS FEP benefit cap",
          "$2,500 per member every 5 years.",
          `${categorySummary[3]?.count ?? 0} sample lines require benefit-history review.`,
          "Transfer only verified excess after applying the real cap.",
        ],
        [
          "3",
          "Hearing-aid style",
          "The V-code must match the dispensed device style.",
          `${categorySummary[0]?.count ?? 0} lines need invoice and code comparison.`,
          "Correct only when invoice and chart support the replacement code.",
        ],
        [
          "4",
          "Prior authorization",
          "Plan approval must cover the service date and rendering provider.",
          `${categorySummary[1]?.count ?? 0} lines lack complete authorization evidence.`,
          "Appeal only with valid approval evidence.",
        ],
        [
          "5",
          "Audiometry bundling",
          "Use loaded NCCI PTP edits and valid modifiers.",
          "No separate dollar estimate is claimed in this sample.",
          "Review 92557 combinations before submission.",
        ],
      ],
    ),
  ],
);

add(
  "Guideline review",
  "GUIDELINE REVIEW · RULES 6–10",
  "Filing, posting, and documentation controls",
  [
    ...table(
      ["#", "Rule area", "Governing rule", "What the sample shows", "Audit verdict"],
      [
        [
          "6",
          "Timely filing",
          "Use the payer limit configured in engine settings.",
          `${categorySummary[2]?.count ?? 0} lines require submission proof.`,
          "Do not promise recovery without timely acceptance evidence.",
        ],
        [
          "7",
          "Paid but not posted",
          "Payments in remits should reduce A/R promptly.",
          `${paidRows.length} rows contain ${usd(paidNotPosted)} in received payments.`,
          "Post and reconcile within two business days.",
        ],
        [
          "8",
          "Invoice documentation",
          "Device claims require brand, model, serial number, and delivery evidence.",
          `${categorySummary[0]?.count ?? 0} sampled lines are in coding/records.`,
          "Send a complete packet on first submission.",
        ],
        [
          "9",
          "Coordination of benefits",
          "The correct primary payer must adjudicate first.",
          `${categorySummary[4]?.count ?? 0} lines need payer-order verification.`,
          "Correct payer order and void duplicates.",
        ],
        [
          "10",
          "Patient responsibility",
          "Transfer only verified noncovered or benefit-excess amounts.",
          "Benefit-limit rows remain in insurance A/R pending verification.",
          "Document benefit history and signed financial responsibility.",
        ],
      ],
    ),
    {
      kind: "callout",
      value: "Rule values preserved",
      detail:
        "The BCBS FEP cap remains $2,500 per member every 5 years. Claim dollars are fictional; plan limits and filing rules are not scaled.",
      tone: "info",
    },
  ],
);

add("Findings", "DETAILED FINDINGS · 1–4", "Where the fictional revenue is delayed", [
  {
    kind: "finding",
    number: "1",
    value: `${claimRows.length} sampled lines require follow-up`,
    detail: `${usd(pendingTotal)} across five payer groups. By service year: ${pendingByYear.map((row) => `${row.year}: ${usd(row.total)}`).join(" · ")}.`,
  },
  ...table(
    ["Root cause", "Lines", "Amount ($)"],
    categorySummary.map((row) => [row.category, String(row.count), cellMoney(row.total)]),
  ),
  {
    kind: "finding",
    number: "2",
    value: `Payments of ${usd(paidNotPosted)} are not posted`,
    detail: `${paidRows.length} fictional remits show payment while the full billed balance remains in A/R.`,
  },
  {
    kind: "finding",
    number: "3",
    value: `${unbilled.length} services remain unbilled`,
    detail: `The fictional charge log totals ${usd(unbilledTotal)}. Each service must be verified for payer, authorization, and filing deadline before submission.`,
  },
  {
    kind: "finding",
    number: "4",
    value: "Aging is concentrated in older buckets",
    detail: `${usd(over90)} (${pct(over90, totalAr)}%) of A/R is older than 90 days.`,
  },
]);

add("Findings", "DETAILED FINDINGS · 5–8", "Process fixes behind the numbers", [
  {
    kind: "finding",
    number: "5",
    value: "Device documentation is incomplete",
    detail: `${categorySummary[0]?.count ?? 0} lines totaling ${usd(categorySummary[0]?.total ?? 0)} need invoice, style, and delivery review.`,
  },
  {
    kind: "finding",
    number: "6",
    value: "Authorization and benefit checks happen too late",
    detail: `${(categorySummary[1]?.count ?? 0) + (categorySummary[3]?.count ?? 0)} sampled lines fall into authorization or benefit-limit categories.`,
  },
  {
    kind: "finding",
    number: "7",
    value: "Filing evidence is not attached to appeals",
    detail: `${categorySummary[2]?.count ?? 0} lines totaling ${usd(categorySummary[2]?.total ?? 0)} require proof of timely original submission.`,
  },
  {
    kind: "finding",
    number: "8",
    value: "Payer order and posting require reconciliation",
    detail: `${categorySummary[4]?.count ?? 0} COB lines and ${paidRows.length} paid-not-posted rows should be resolved before the next aging review.`,
  },
  {
    kind: "callout",
    value: "No invented certainty",
    detail:
      "The sample does not classify disputed dollars as collectible until documentation, eligibility, and filing evidence support recovery.",
    tone: "info",
  },
]);

add(
  "Recovery & action plan",
  "RECOVERY OUTLOOK",
  "Start with posted cash and verified charge capture",
  [
    ...table(
      ["Bucket", "Estimate ($)", "Basis"],
      [
        [
          "Paid, not posted",
          cellMoney(paidNotPosted),
          `${paidRows.length} remit rows with received payments`,
        ],
        [
          "Unbilled services",
          `${cellMoney(Math.round(unbilledTotal * 0.55))}–${cellMoney(Math.round(unbilledTotal * 0.78))}`,
          `${unbilled.length} services; collection is below billed charges`,
        ],
        [
          "Recent correctable claims",
          `${cellMoney(Math.round(pendingTotal * 0.12))}–${cellMoney(Math.round(pendingTotal * 0.22))}`,
          "Documentation, authorization, and COB lines after evidence review",
        ],
        [
          "Near-term total",
          `${cellMoney(recoverableLow)}–${cellMoney(recoverableHigh)}`,
          "Sum of the three ranges above",
        ],
      ],
    ),
    {
      kind: "action",
      value: "First two weeks",
      extra: [
        "Post all received payments",
        "Verify every unbilled service",
        "Attach invoices and delivery records",
        "Sort appeals by deadline",
      ],
    },
    {
      kind: "action",
      value: "Within 30 days",
      extra: [
        "Resolve COB exceptions",
        "Confirm authorization records",
        "Apply benefit caps",
        "Close unsupported balances",
      ],
    },
    {
      kind: "action",
      value: "Within 60–90 days",
      extra: [
        "Audit first-pass documentation",
        "Measure clean-claim rate",
        "Review aging by owner",
        "Repeat the sample",
      ],
    },
  ],
);

add("Recommendations", "RECOMMENDATIONS · PRACTICE OWNER", "What the owner needs to do", [
  {
    kind: "recommendation",
    number: "1",
    value: "Name one revenue-cycle owner",
    detail: "Give one person authority over front desk, clinical, billing, and posting handoffs.",
    timing: "Week 1",
  },
  {
    kind: "recommendation",
    number: "2",
    value: "Approve the payer-rule matrix",
    detail:
      "Keep the BCBS FEP $2,500 per 5-year cap, filing limits, and authorization rules current.",
    timing: "Week 1",
  },
  {
    kind: "recommendation",
    number: "3",
    value: "Review aged exceptions weekly",
    detail: `Start with the ${usd(over90)} over-90-day balance and assign each item a disposition.`,
    timing: "30 days",
  },
  {
    kind: "recommendation",
    number: "4",
    value: "Require reason-coded adjustments",
    detail: "No adjustment or patient transfer without a documented reason and approval.",
    timing: "30 days",
  },
  ...table(
    ["Metric", "Today", "90 days", "6 months"],
    [
      ["A/R over 90 days", `${pct(over90, totalAr)}%`, "Under 30%", "Under 15%"],
      ["Paid but unposted", usd(paidNotPosted), "$0", "$0"],
      ["Unbilled services", String(unbilled.length), "0", "0"],
      ["Practice score", String(score), "74", "86+"],
    ],
  ),
]);

add(
  "Recommendations",
  "RECOMMENDATIONS · PRACTICE MANAGER",
  "What the practice manager needs to do",
  [
    {
      kind: "recommendation",
      number: "1",
      value: "Verify benefits before ordering",
      detail:
        "Record plan type, network, allowance, frequency limit, authorization, and payer order.",
      timing: "Week 1",
    },
    {
      kind: "recommendation",
      number: "2",
      value: "Complete the dispensing packet",
      detail:
        "Invoice, brand, model, serial number, signed delivery receipt, and device style belong together.",
      timing: "Week 1",
    },
    {
      kind: "recommendation",
      number: "3",
      value: "Reconcile the dispensing log daily",
      detail: `Clear the ${unbilled.length}-service fictional backlog and prevent new omissions.`,
      timing: "Week 1",
    },
    {
      kind: "recommendation",
      number: "4",
      value: "Answer billing questions in three days",
      detail: "Use a tracked exception list with one named owner per item.",
      timing: "30 days",
    },
    {
      kind: "recommendation",
      number: "5",
      value: "Review returns and exchanges",
      detail: "Void returned-device claims and update the code when device style changes.",
      timing: "30 days",
    },
    {
      kind: "recommendation",
      number: "6",
      value: "Train staff on hearing-aid V-codes",
      detail: "Match binaural or monaural status and device style to the billed code.",
      timing: "90 days",
    },
  ],
);

add("Recommendations", "RECOMMENDATIONS · BILLING TEAM", "What the billing team needs to do", [
  {
    kind: "recommendation",
    number: "1",
    value: "Post the payment backlog",
    detail: `Clear the ${paidRows.length} rows totaling ${usd(paidNotPosted)} first.`,
    timing: "Today",
  },
  {
    kind: "recommendation",
    number: "2",
    value: "Use a complete-claim stop check",
    detail: "Do not submit hearing-aid claims without matching device and delivery documentation.",
    timing: "Week 1",
  },
  {
    kind: "recommendation",
    number: "3",
    value: "Apply payer rules before submission",
    detail:
      "Use the real FEP cap, authorization requirements, NCCI edits, and payer filing limits.",
    timing: "Week 1",
  },
  {
    kind: "recommendation",
    number: "4",
    value: "Work appeals by deadline",
    detail: `Start with the ${categorySummary[2]?.count ?? 0} timely-filing sample rows.`,
    timing: "Week 1",
  },
  {
    kind: "recommendation",
    number: "5",
    value: "Record every payer touch",
    detail: "Store call reference, upload confirmation, and next due date.",
    timing: "30 days",
  },
  {
    kind: "recommendation",
    number: "6",
    value: "Report monthly KPIs",
    detail: "Track denial rate, clean claims, days in A/R, posting lag, and aging by owner.",
    timing: "Ongoing",
  },
]);

add("Our approach", "OUR APPROACH", "How REVCONTROL would take this on", [
  {
    kind: "approach",
    value: "1. Reconcile",
    detail: `Tie the ${usd(totalAr)} payer aging to claims, remits, and patient balances.`,
  },
  {
    kind: "approach",
    value: "2. Recover",
    detail: "Post $13,512, verify unbilled services, then correct supported claims.",
  },
  {
    kind: "approach",
    value: "3. Prevent",
    detail: "Move benefit, authorization, device, and delivery checks ahead of claim submission.",
  },
  {
    kind: "approach",
    value: "4. Re-measure",
    detail: "Repeat the same scorecard after 90 days and compare like-for-like metrics.",
  },
  {
    kind: "cta",
    value: "Next step: a 30-minute review of these findings",
    detail: "We will walk through the fictional claim-level appendix and the first two weeks.",
    extra: ["", "info@revcontrolai.com", "ucontrolbilling.com"],
  },
  {
    kind: "callout",
    value: "Sample only",
    detail:
      "This report contains fictional data and does not represent a real practice, patient, payer determination, or recovery guarantee.",
    tone: "info",
  },
]);

claimRows
  .reduce<ClaimRow[][]>((groups, row, index) => {
    const group = Math.floor(index / 13);
    (groups[group] ??= []).push(row);
    return groups;
  }, [])
  .forEach((rows, index, all) =>
    add("Appendix", "APPENDIX", `A. Fictional claim review (${index + 1}/${all.length})`, [
      ...(index === 0
        ? [
            {
              kind: "text",
              value: `${claimRows.length} independently generated lines totaling ${usd(pendingTotal)}. Dates span 2024–2026; every amount is between $900 and $7,500.`,
            } as RcmBlock,
          ]
        : []),
      ...table(
        [
          "Acct",
          "Patient",
          "DOS",
          "Amount ($)",
          "Payer",
          "Category",
          "Issue",
          "Plan / rule verdict",
        ],
        appendixRows(rows),
      ),
    ]),
  );

add("Appendix", "APPENDIX", `B. Paid, not posted (${usd(paidNotPosted)})`, [
  ...table(
    ["Acct", "Patient", "Payer", "Balance ($)", "Paid ($)", "Note"],
    paidRows.map((row) => [
      row.account,
      row.patient,
      row.payer,
      cellMoney(row.balance),
      cellMoney(row.paid),
      "Payment received; post and reconcile",
    ]),
  ),
  {
    kind: "callout",
    value: "Reconciliation",
    detail: `${paidRows.map((row) => usd(row.paid)).join(" + ")} = ${usd(paidNotPosted)} paid but not posted.`,
    tone: "info",
  },
  { kind: "heading", value: "C. Unbilled service log" },
  ...table(
    ["Item", "Service date", "Charge ($)", "Next step"],
    unbilled.map((amount, index) => [
      `UB-${String(index + 1).padStart(3, "0")}`,
      randomDate(index + 70),
      cellMoney(amount),
      "Verify payer, authorization, documentation, and filing deadline",
    ]),
  ),
]);

add("Appendix", "APPENDIX", "D. A/R aging reconciliation", [
  ...table(
    ["Payer", "0–30", "31–60", "61–90", "91–120", "120+", "Total ($)"],
    arPayers.map((row) => [
      row.payer,
      cellMoney(row.current),
      cellMoney(row.d31),
      cellMoney(row.d61),
      cellMoney(row.d91),
      cellMoney(row.old),
      cellMoney(payerBalance(row)),
    ]),
  ),
  {
    kind: "text",
    value: `Payer rows total **${usd(totalAr)}**. Bucket totals: 0–30 ${usd(arBuckets.current)}; 31–60 ${usd(arBuckets.d31)}; 61–90 ${usd(arBuckets.d61)}; 91–120 ${usd(arBuckets.d91)}; 120+ ${usd(arBuckets.old)}.`,
  },
  { kind: "heading", value: "Synthetic generation note" },
  {
    kind: "text",
    value: `Fixed seed ${SEED}. The 38 claim rows, names, accounts, dates, payer assignments, and amounts were generated from scratch for this sample and are not transformations of another report.`,
  },
]);

add("Appendix", "APPENDIX", "E. Control totals and assumptions", [
  ...table(
    ["Control", "Value", "How it ties"],
    [
      ["Claim review", usd(pendingTotal), `${claimRows.length} appendix A rows`],
      ["Paid, not posted", usd(paidNotPosted), `${paidRows.length} appendix B payment rows`],
      ["Unbilled charges", usd(unbilledTotal), `${unbilled.length} appendix C services`],
      ["Insurance A/R", usd(totalAr), `${arPayers.length} payer rows and five aging buckets`],
      ["A/R over 90 days", usd(over90), `91–120 plus 120+; ${pct(over90, totalAr)}% of total A/R`],
      [
        "Near-term recovery",
        `${usd(recoverableLow)}–${usd(recoverableHigh)}`,
        "Posting + charge-capture range + recent supported claims",
      ],
    ],
  ),
  {
    kind: "callout",
    value: "Plan rule",
    detail:
      "BCBS FEP hearing-aid cap: $2,500 per member every 5 years. This rule is not altered by the fictional claim generation.",
    tone: "info",
  },
  { kind: "contact", value: "info@revcontrolai.com", detail: "ucontrolbilling.com" },
]);

export const demoHearingFacts = {
  recoverableLow,
  seed: SEED,
  claimCount: claimRows.length,
  claimAmounts: claimRows.map((row) => row.amount),
  claimDates: claimRows.map((row) => row.dos),
  claimNames: claimRows.map((row) => row.patient),
  pendingTotal,
  categoryTotal: sum(categorySummary, (row) => row.total),
  paidNotPosted,
  paidRowsTotal: sum(paidRows, (row) => row.paid),
  unbilledTotal,
  totalAr,
  payerTotal: sum(arPayers, payerBalance),
  bucketTotal: arBuckets.current + arBuckets.d31 + arBuckets.d61 + arBuckets.d91 + arBuckets.old,
  over90,
  capRule: 2500,
};

export const demoHearingReport: RcmAuditReport = {
  template: "rcm_ar_audit",
  practiceName: `${practice}, ${place}`,
  practiceShort: short,
  brandName: "Harborlight Audiology",
  specialtyLine: `Audiology & Hearing Aids · ${place}`,
  headerBrand: "REVCONTROL",
  tagline: "Revenue Cycle Management",
  reportDate: "September 2026",
  footer: "Sample report · Fictional data · ucontrolbilling.com",
  reportTitle: "Revenue Cycle & A/R Audit",
  banner: "Sample data",
  pdfName: "Harborlight_Hearing_Center_Sample_Audit.pdf",
  pages,
};
