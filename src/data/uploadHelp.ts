export type ExportKind = "remittance" | "claims" | "ar_aging" | "denial_report" | "fee_schedule" | "staff_roster";
export type ExportSource = "Your PM system" | "Your clearinghouse" | "Fill our template";

export const STANDARD_EXPORT_RULE =
  "Last 12 months (minimum 6) by date of service, one row per CPT line, Excel or CSV, no PDFs or screenshots.";
export const BEFORE_UPLOADING_RULE =
  "Before uploading, delete patient name, DOB, address, phone and member ID columns.";
export const EDI_PREFERENCE_RULE =
  "For 835/837P: prefer original files from your clearinghouse, then your PM's line-level report, then our template.";

export const DRAFT_SYSTEMS = [
  "DrChrono",
  "Tebra (Kareo)",
  "AdvancedMD",
  "eClinicalWorks",
  "SimplePractice",
  "TherapyNotes",
  "Valant",
  "Office Ally PracticeMate",
  "athenahealth",
  "NextGen",
  "CollaborateMD",
  "CareTracker",
  "ModMed (EMA / PM)",
  "Nextech",
] as const;

const PM_ALIASES: Record<string, string> = {
  "Kareo / Tebra": "Tebra (Kareo)",
  ModMed: "ModMed (EMA / PM)",
};

export function normalizePmSystem(system: string | null | undefined): string {
  const trimmed = system?.trim();
  if (!trimmed) return "Other";
  return PM_ALIASES[trimmed] ?? trimmed;
}

export const EXPORT_RULES = {
  remittance: { required: true, months: 12, minimumMonths: 6, dateBasis: "remittance/check date" },
  claims: { required: true, months: 12, minimumMonths: 6, dateBasis: "date of service" },
  ar_aging: { required: true, months: null, minimumMonths: null, dateBasis: "current snapshot" },
  denial_report: { required: false, months: 12, minimumMonths: 6, dateBasis: "denial date" },
  fee_schedule: { required: false, months: null, minimumMonths: null, dateBasis: "current contracts" },
  staff_roster: { required: false, months: null, minimumMonths: null, dateBasis: "current roster" },
} as const;

export const EXPORT_HELP: Record<ExportKind, { title: string; range: string; settings: string[]; mistakes: string[] }> = {
  remittance: {
    title: "835 remittances / payment detail",
    range: "Export the last 12 months (minimum 6) by date of service, one row per CPT line, Excel or CSV, no PDFs or screenshots. Include all payers and all locations in this practice for the same coverage period as your charges.",
    settings: [
      EDI_PREFERENCE_RULE,
      "Export Excel or CSV with one row per CPT line: claim number, line number, CPT, payer, billed, allowed, paid, patient responsibility, adjustment group, CARC/RARC and check date. No PDFs or screenshots.",
      "Keep denied/zero-paid lines and adjustment details. Preserve claim and line identifiers as text; do not total or pivot the export.",
      BEFORE_UPLOADING_RULE,
    ],
    mistakes: ["A payment summary containing only payer totals cannot link payments to claim lines.", "Paper EOBs and payers not enrolled for electronic remittance are not included in an ERA download. Ask your biller how to cover missing payers.", "Do not submit overlapping copies of the same remittance from both the PM system and clearinghouse."],
  },
  claims: {
    title: "837P claims / charge detail",
    range: "Export the last 12 months (minimum 6) by date of service, one row per CPT line, Excel or CSV, no PDFs or screenshots. Include all billed providers, locations and payers for this practice.",
    settings: [
      EDI_PREFERENCE_RULE,
      "Do not upload institutional 837I files or claim acknowledgement files (999/277) as claims. For spreadsheet exports, use Excel or CSV with one row per CPT line (claim number, line number, service date, rendering NPI, payer, place of service, CPT, modifiers, units, diagnoses, charge and claim-created date). No PDFs or screenshots.",
      "Include paid, unpaid and denied claims, not only open balances. Retain leading zeros, full identifiers and modifier/diagnosis fields; leave the header row intact.",
      BEFORE_UPLOADING_RULE,
    ],
    mistakes: ["A claim-total or provider-productivity summary loses service-line detail.", "Filtering by payment/posting date instead of service date gives a different claim cohort.", "Export either 837P or equivalent charge detail for the same claims, rather than duplicate overlapping sets."],
  },
  ar_aging: {
    title: "A/R aging snapshot",
    range: "Run a current as-of snapshot and retain its snapshot date so older unpaid balances remain visible. Standard audit coverage: last 12 months (minimum 6) by date of service, one row per CPT line, Excel or CSV, no PDFs or screenshots.",
    settings: [
      "Export Excel or CSV insurance A/R aging grouped by payer, with the snapshot date, payer and outstanding age buckets (0–30, 31–60, 61–90, 91–120 and over 120 days). No PDFs or screenshots.",
      "Include all locations in this practice and retain the report's bucket labels. Identify patient/self-pay balances separately; do not silently mix them with insurance A/R.",
      "Use the reporting system's existing aging definition. Do not recalculate aging in a spreadsheet or rename buckets into different ranges.",
      BEFORE_UPLOADING_RULE,
    ],
    mistakes: ["A collections report is not an A/R snapshot.", "Omitting older balances understates aging; combining multiple snapshots duplicates the same balances.", "A/R aging does not supply service-line denial reason codes or replace 835/charge data."],
  },
  denial_report: {
    title: "Denial report (optional)",
    range: "Export the last 12 months (minimum 6) by date of service, one row per CPT line, Excel or CSV, no PDFs or screenshots. Include the same coverage period as your claims and payments.",
    settings: [
      "Export Excel or CSV denied lines with one row per CPT line: claim number, line number, CPT, payer, denial date, denied amount and CARC/RARC or the system's reason code. No PDFs or screenshots.",
      "Retain original reasons/statuses, including subsequently appealed or resolved denials if the report supports historical events. Do not replace codes with free-text guesses.",
      "This report supplements incomplete 835 denial details; it is optional and does not replace the three required checklist items.",
      BEFORE_UPLOADING_RULE,
    ],
    mistakes: ["An open-denial work queue may omit resolved historical denials; tell the reviewer about that limitation.", "Clearinghouse rejections (999/277) are not payer adjudication denials.", "Payer totals, screenshots and copied narrative notes are not a line-level denial export."],
  },
  fee_schedule: {
    title: "Payer fee schedules",
    range: "Use current payer contracts.",
    settings: [
      "Optional: Excel or CSV with one row per payer and CPT (plus modifier when applicable) and the contracted rate. No PDFs or screenshots. This supports commercial underpayment checks; it does not replace the three required reports.",
      BEFORE_UPLOADING_RULE,
    ],
    mistakes: [],
  },
  staff_roster: {
    title: "Staff roster",
    range: "Use the current staff roster.",
    settings: ["Optional: Excel or CSV with first name, last name, role and NPI if available, used for non-provider exclusion screening. No PDFs or screenshots. Staff can also be entered in Settings. Do not paste names or roster contents into chat."],
    mistakes: [],
  },
};

/** The chat and upload checklist use the same export requirements. */
export function auditUploadKnowledge() {
  return Object.entries(EXPORT_HELP).map(([kind, help]) =>
    `${help.title} (${EXPORT_RULES[kind as ExportKind].required ? "required" : "optional"}): ${help.range}\n${help.settings.join("\n")}`,
  ).join("\n\n");
}

type BillingReportKind = "remittance" | "claims" | "ar_aging" | "denial_report";

export type PmExportProfile = {
  clearinghouse: string;
  sources: Record<ExportKind, ExportSource>;
  rejections: ExportSource;
  ediFromClearinghouse: ("835" | "837P")[];
  pmReports: Partial<Record<BillingReportKind, string | true>>;
  templateOnly?: boolean;
};

const DEFAULT_SOURCES: Record<ExportKind, ExportSource> = {
  remittance: "Your clearinghouse",
  claims: "Your clearinghouse",
  ar_aging: "Your PM system",
  denial_report: "Your PM system",
  fee_schedule: "Fill our template",
  staff_roster: "Fill our template",
};

function standardEdiProfile(clearinghouse: string): PmExportProfile {
  return {
    clearinghouse,
    sources: { ...DEFAULT_SOURCES },
    rejections: "Your PM system",
    ediFromClearinghouse: ["835", "837P"],
    pmReports: { remittance: true, claims: true, ar_aging: true, denial_report: true },
  };
}

export const PM_EXPORT_PROFILES: Record<(typeof DRAFT_SYSTEMS)[number], PmExportProfile> = {
  DrChrono: standardEdiProfile("Change Healthcare / TriZetto (ePS backup; Carisk for workers' comp & auto)"),
  "Tebra (Kareo)": standardEdiProfile("TriZetto"),
  AdvancedMD: standardEdiProfile("Waystar (preferred) / Change Healthcare"),
  eClinicalWorks: {
    clearinghouse: "Change Healthcare / TriZetto",
    sources: { ...DEFAULT_SOURCES },
    rejections: "Your clearinghouse",
    ediFromClearinghouse: ["835", "837P"],
    pmReports: {
      remittance: "371.05 Financial Analysis at CPT Level - Detail",
      claims: "371.05 Financial Analysis at CPT Level - Detail (or 371.02 Charges at CPT Level)",
      ar_aging: "31.09 Payer Claim Aging",
      denial_report: "36.22 Claim Level Denials",
    },
  },
  SimplePractice: {
    clearinghouse: "Stedi (built in)",
    sources: { ...DEFAULT_SOURCES, claims: "Your PM system" },
    rejections: "Your PM system",
    ediFromClearinghouse: ["835"],
    pmReports: { remittance: true, claims: true, ar_aging: true, denial_report: true },
  },
  TherapyNotes: {
    clearinghouse: "CLAIM.MD (built in)",
    sources: {
      remittance: "Fill our template",
      claims: "Fill our template",
      ar_aging: "Fill our template",
      denial_report: "Fill our template",
      fee_schedule: "Fill our template",
      staff_roster: "Fill our template",
    },
    rejections: "Fill our template",
    ediFromClearinghouse: [],
    pmReports: {},
    templateOnly: true,
  },
  Valant: {
    clearinghouse: "Two integrated clearinghouses",
    sources: { ...DEFAULT_SOURCES, remittance: "Your PM system", claims: "Your PM system" },
    rejections: "Your clearinghouse",
    ediFromClearinghouse: [],
    pmReports: { remittance: true, claims: true, ar_aging: true, denial_report: true },
  },
  "Office Ally PracticeMate": {
    clearinghouse: "Office Ally (built in)",
    sources: { ...DEFAULT_SOURCES, denial_report: "Fill our template" },
    rejections: "Fill our template",
    ediFromClearinghouse: ["835", "837P"],
    pmReports: { remittance: true, claims: true, ar_aging: true },
  },
  athenahealth: standardEdiProfile("athenahealth (own)"),
  NextGen: standardEdiProfile("NextGen EDI / partner"),
  CollaborateMD: {
    clearinghouse: "CollaborateMD (built in)",
    sources: { ...DEFAULT_SOURCES, remittance: "Your PM system", claims: "Your PM system" },
    rejections: "Your clearinghouse",
    ediFromClearinghouse: [],
    pmReports: { remittance: true, claims: true, ar_aging: true, denial_report: true },
  },
  CareTracker: standardEdiProfile("Secure Connect"),
  "ModMed (EMA / PM)": {
    clearinghouse: "TriZetto",
    sources: {
      ...DEFAULT_SOURCES,
      remittance: "Your PM system",
      claims: "Your PM system",
      denial_report: "Your clearinghouse",
    },
    rejections: "Your clearinghouse",
    ediFromClearinghouse: [],
    pmReports: { remittance: true, claims: true, ar_aging: true },
  },
  Nextech: standardEdiProfile("Your clearinghouse"),
};

export function pmExportProfile(system: string): PmExportProfile | null {
  const normalized = normalizePmSystem(system);
  return (PM_EXPORT_PROFILES as Record<string, PmExportProfile>)[normalized] ?? null;
}

export function exportKind(types: string[]): ExportKind | null {
  if (types.some(t => ["835", "payment_detail"].includes(t))) return "remittance";
  if (types.some(t => ["837P", "charge_detail"].includes(t))) return "claims";
  if (types.includes("ar_aging")) return "ar_aging";
  if (types.includes("denial_report")) return "denial_report";
  return null;
}

export function checklistKind(types: string[]): ExportKind | null {
  const billing = exportKind(types);
  if (billing) return billing;
  if (types.includes("fee_schedule")) return "fee_schedule";
  if (types.includes("staff_roster")) return "staff_roster";
  return null;
}

export function checklistItemSource(system: string, types: string[]): ExportSource | null {
  const kind = checklistKind(types);
  if (!kind) return null;
  const profile = pmExportProfile(system);
  return profile ? profile.sources[kind] : DEFAULT_SOURCES[kind];
}

function whereSteps(system: string, profile: PmExportProfile, kind: BillingReportKind): string[] {
  if (profile.templateOnly) {
    const label =
      kind === "remittance" ? "Payments" : kind === "claims" ? "Charges" : kind === "ar_aging" ? "A/R aging" : "Denial report";
    return [
      `Fill our ${label} template (Excel or CSV).`,
      `${system} uses ${profile.clearinghouse}; use our templates for all reports.`,
    ];
  }
  if (kind === "remittance") {
    const pmReport = profile.pmReports.remittance;
    const pmFallback =
      typeof pmReport === "string"
        ? `export ${pmReport} from ${system}`
        : `export your line-level payments report from ${system}`;
    if (profile.ediFromClearinghouse.includes("835")) {
      return [
        `Prefer original 835 files from your clearinghouse (${profile.clearinghouse}).`,
        `If original 835 files are unavailable, ${pmFallback}.`,
        "If neither is available, fill our Payments template (Excel or CSV).",
      ];
    }
    return [
      `Export your line-level payments report from ${system}. ${EDI_PREFERENCE_RULE}`,
      "If unavailable, fill our Payments template (Excel or CSV).",
    ];
  }
  if (kind === "claims") {
    const pmReport = profile.pmReports.claims;
    const pmFallback =
      typeof pmReport === "string"
        ? `export ${pmReport} from ${system}`
        : `export your line-level charges report from ${system}`;
    if (profile.ediFromClearinghouse.includes("837P")) {
      return [
        `Prefer original 837P files from your clearinghouse (${profile.clearinghouse}).`,
        `If original 837P files are unavailable, ${pmFallback}.`,
        "If neither is available, fill our Charges template (Excel or CSV).",
      ];
    }
    return [
      `Export your line-level charges report from ${system}. ${EDI_PREFERENCE_RULE}`,
      "If unavailable, fill our Charges template (Excel or CSV).",
    ];
  }
  if (kind === "ar_aging") {
    const pmReport = profile.pmReports.ar_aging;
    return [
      typeof pmReport === "string"
        ? `Export ${pmReport} from ${system} as Excel or CSV.`
        : `Export your A/R aging report by payer from ${system} as Excel or CSV.`,
      "If unavailable, fill our A/R aging template (Excel or CSV).",
    ];
  }
  const source = profile.sources.denial_report;
  if (source === "Fill our template") {
    return [
      "Fill our Denial report template (Excel or CSV).",
      `Claim rejections for ${system} also use our template.`,
    ];
  }
  if (source === "Your clearinghouse") {
    return [
      `Export your line-level denials report from your clearinghouse (${profile.clearinghouse}) as Excel or CSV.`,
      `Claim rejections for ${system} also come from ${profile.clearinghouse}. If a line-level denials export is unavailable, use 835 files or fill our Denial report template.`,
    ];
  }
  const pmReport = profile.pmReports.denial_report;
  const rejectionNote =
    profile.rejections === "Your clearinghouse"
      ? `Claim rejections come from your clearinghouse (${profile.clearinghouse}).`
      : `Claim rejections are also exported from ${system}.`;
  return [
    typeof pmReport === "string"
      ? `Export ${pmReport} from ${system} as Excel or CSV (one row per CPT line; if your export is claim-level without CPT codes, use 835 files or fill our Denial report template).`
      : `Export your line-level denials report from ${system} as Excel or CSV.`,
    rejectionNote,
  ];
}

export function draftExportHelp(system: string, types: string[]) {
  const normalized = normalizePmSystem(system);
  const profile = pmExportProfile(normalized);
  const kind = exportKind(types) as BillingReportKind | null;
  if (!profile || !kind) return null;
  return {
    ...EXPORT_HELP[kind],
    kind,
    system: normalized,
    source: profile.sources[kind],
    clearinghouse: profile.clearinghouse,
    rejectionsSource: profile.rejections,
    where: whereSteps(normalized, profile, kind),
    standardRule: STANDARD_EXPORT_RULE,
    beforeUploading: BEFORE_UPLOADING_RULE,
  };
}