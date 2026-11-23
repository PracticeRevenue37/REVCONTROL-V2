export type ExportKind = "remittance" | "claims" | "ar_aging" | "denial_report" | "fee_schedule" | "staff_roster";
export const DRAFT_SYSTEMS = ["ModMed (EMA / PM)", "Nextech", "athenahealth"] as const;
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
    range: "Export the last 12 months (minimum 6), filtered by remittance or check date. Include all payers and all locations in this practice. Use the same coverage period as the claims export; late payments may relate to earlier services.",
    settings: ["Download original electronic 835 files when available, not a PDF EOB or screen print. A ZIP of original files is accepted within the upload size limits.", "If original files are unavailable, export CSV or Excel payment detail with one row per service line: claim number, line number, CPT, payer, billed, allowed, paid, patient responsibility, adjustment group, CARC/RARC and check date.", "Keep denied/zero-paid lines and adjustment details. Preserve claim and line identifiers as text; do not total or pivot the export."],
    mistakes: ["A payment summary containing only payer totals cannot link payments to claim lines.", "Paper EOBs and payers not enrolled for electronic remittance are not included in an ERA download. Ask your biller how to cover missing payers.", "Do not submit overlapping copies of the same remittance from both the PM system and clearinghouse."],
  },
  claims: {
    title: "837P claims / charge detail",
    range: "Export the last 12 months of service dates (minimum 6), matching the payment period. Include all billed providers, locations and payers for this practice.",
    settings: ["Use original outbound professional 837P claim files from the claims/clearinghouse archive when available. Do not use institutional 837I files or claim acknowledgement files (999/277).", "Alternatively export CSV or Excel charge detail, one row per service line, with claim number, line number, patient account, service date, rendering NPI, payer, place of service, CPT, modifiers, units, diagnoses, charge and claim-created date.", "Include paid, unpaid and denied claims, not only open balances. Retain leading zeros, full identifiers and modifier/diagnosis fields; leave the header row intact."],
    mistakes: ["A claim-total or provider-productivity summary loses service-line detail.", "Filtering by payment/posting date instead of service date gives a different claim cohort.", "Export either 837P or equivalent charge detail for the same claims, rather than duplicate overlapping sets."],
  },
  ar_aging: {
    title: "A/R aging snapshot",
    range: "Run a current as-of snapshot and retain its snapshot date. Do not restrict outstanding A/R to only the last 12 months: older unpaid balances must remain visible.",
    settings: ["Export CSV or Excel insurance A/R aging grouped by payer, with the snapshot date, payer and outstanding age buckets (0–30, 31–60, 61–90, 91–120 and over 120 days).", "Include all locations in this practice and retain the report's bucket labels. Identify patient/self-pay balances separately; do not silently mix them with insurance A/R.", "Use the reporting system's existing aging definition. Do not recalculate aging in a spreadsheet or rename buckets into different ranges."],
    mistakes: ["A collections report is not an A/R snapshot.", "Omitting older balances understates aging; combining multiple snapshots duplicates the same balances.", "A/R aging does not supply service-line denial reason codes or replace 835/charge data."],
  },
  denial_report: {
    title: "Denial report (optional)",
    range: "Use the same 12-month coverage period (minimum 6 where that is the available audit period), filtered by denial date. State the date basis if the report uses posting date instead.",
    settings: ["Export CSV or Excel denied service lines with claim number, line number, CPT, payer, denial date, denied amount and CARC/RARC or the system's reason code.", "Retain original reasons/statuses, including subsequently appealed or resolved denials if the report supports historical events. Do not replace codes with free-text guesses.", "This report supplements incomplete 835 denial details; it is optional and does not replace the three required checklist items."],
    mistakes: ["An open-denial work queue may omit resolved historical denials; tell the reviewer about that limitation.", "Clearinghouse rejections (999/277) are not payer adjudication denials.", "Payer totals, screenshots and copied narrative notes are not a line-level denial export."],
  },
  fee_schedule: {
    title: "Payer fee schedules",
    range: "Use current payer contracts.",
    settings: ["Optional: CSV or Excel with one row per payer and CPT (plus modifier when applicable) and the contracted rate. This supports commercial underpayment checks; it does not replace the three required reports."],
    mistakes: [],
  },
  staff_roster: {
    title: "Staff roster",
    range: "Use the current staff roster.",
    settings: ["Optional: CSV or Excel with first name, last name, role and NPI if available, used for non-provider exclusion screening. Staff can also be entered in Settings. Do not paste names or roster contents into chat."],
    mistakes: [],
  },
};

/** The chat and upload checklist use the same export requirements. */
export function auditUploadKnowledge() {
  return Object.entries(EXPORT_HELP).map(([kind, help]) =>
    `${help.title} (${EXPORT_RULES[kind as ExportKind].required ? "required" : "optional"}): ${help.range}\n${help.settings.join("\n")}`,
  ).join("\n\n");
}

const locations: Record<string, Partial<Record<ExportKind, string[]>>> = {
  "ModMed (EMA / PM)": {
    remittance: ["In ModMed PM (not the EMA chart), look in Billing for the ERA/remittance workspace. Select the practice locations, payers and check-date range, then look for an original 835 download.", "If you cannot download 835s, look for a service-line payment/adjustment export in PM Financial Reporting, or request the original files from your clearinghouse or ModMed RCM/BOOST billing contact."],
    claims: ["In PM Financial Reporting, look for service-line charge detail. Set the service-date range and export CSV or Excel. Do not use the Production Summary; it does not provide the required line detail.", "For original 837P files instead, look for submitted professional-claim batches in the claims archive or request them from your clearinghouse."],
    ar_aging: ["In PM Financial Reporting, look for insurance aging. Set the current as-of date, group by payer, and export the aging buckets as CSV or Excel."],
    denial_report: ["In Claim Status Sorter, look for the denied claims view. Check whether you can filter by denial date and export historical service lines, including resolved denials.", "If the view only shows current statuses, ask your billing administrator for a historical denial-detail export or use your 835 files for denial detail."],
  },
  Nextech: {
    remittance: ["In your Nextech PM billing workspace, look for ERA or remittance downloads. Set the check-date range and look for an original 835 download.", "If it is unavailable, look for a line-level payment/adjustment export in PM Reports or request original 835s from your clearinghouse or Nextech billing contact."],
    claims: ["In PM Reports or Analytics, search for charge detail or charges by service date. Set the service-date range and export service lines as CSV or Excel.", "For original 837P files instead, check the submitted claims archive or ask your clearinghouse for the professional-claim batches."],
    ar_aging: ["In PM Financial Reports, look for insurance aged receivables. Set the current as-of date, group by payer, and export with the original age buckets."],
    denial_report: ["Look for a denial or claim-status detail report or worklist. Filter by denial date and look for a service-line export that includes resolved denials.", "If the worklist only shows open items, note that limitation and ask for a historical detail report or use the 835s."],
  },
  athenahealth: {
    remittance: ["Open Reports → Report Library. In the available Financial or Billing Operations reports, look for line-level payment or remittance detail. Set the check-date range and download CSV or Excel.", "For original 835 files instead, ask your athena billing administrator where downloads are available for your account, or request the files from your clearinghouse."],
    claims: ["In Reports → Report Library, look in Financial or Billing Operations, or use a saved Report Builder report. Select service-line charge detail, set the service-date range, and download CSV or Excel.", "For original outbound 837P files instead, ask your billing administrator, athena support or clearinghouse for the submitted professional-claim batches."],
    ar_aging: ["In Reports → Report Library, look in Financial for insurance A/R aging. Check that your permissions cover all practice departments and providers, then set the current as-of date and group by payer.", "Download the results. If the report runs offline or on a schedule, retrieve it from Report Inbox and confirm the snapshot date before downloading."],
    denial_report: ["In Reports → Report Library, look in Billing Operations for denial or claim-activity detail, or ask for a saved report with denial reason codes. Set the denial-date range and look for a historical service-line export.", "If only an open worklist is available, note that it excludes resolved cases and use original 835s for historical payer denials."],
  },
};

export function exportKind(types: string[]): ExportKind | null {
  if (types.some(t => ["835", "payment_detail"].includes(t))) return "remittance";
  if (types.some(t => ["837P", "charge_detail"].includes(t))) return "claims";
  if (types.includes("ar_aging")) return "ar_aging";
  if (types.includes("denial_report")) return "denial_report";
  return null;
}

export function draftExportHelp(system: string, types: string[]) {
  const kind = exportKind(types);
  const where = kind ? locations[system]?.[kind] : undefined;
  return kind && where ? { ...EXPORT_HELP[kind], where, kind } : null;
}