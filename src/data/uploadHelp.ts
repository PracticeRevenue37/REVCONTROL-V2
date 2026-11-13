export type ExportKind = "remittance" | "claims" | "ar_aging" | "denial_report";
export const DRAFT_SYSTEMS = ["ModMed (EMA / PM)", "Nextech", "athenahealth"] as const;
export const EXPORT_RULES = {
  remittance: { required: true, months: 12, minimumMonths: 6, dateBasis: "remittance/check date" },
  claims: { required: true, months: 12, minimumMonths: 6, dateBasis: "date of service" },
  ar_aging: { required: true, months: null, minimumMonths: null, dateBasis: "current snapshot" },
  denial_report: { required: false, months: 12, minimumMonths: 6, dateBasis: "denial date" },
} as const;

const common: Record<ExportKind, { title: string; range: string; settings: string[]; mistakes: string[] }> = {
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
};

const locations: Record<string, Record<ExportKind, string[]>> = {
  "ModMed (EMA / PM)": {
    remittance: ["Sign in to ModMed Practice Management / billing, not EMA clinical charts alone. Look in the payment/remittance workspace for ERAs or payment/adjustment reports; exact menu labels need vendor review.", "If ModMed RCM/BOOST handles your billing or the original 835 download is not available to your role, ask your billing contact or connected clearinghouse for the original remittance files."],
    claims: ["In the PM financial reporting area, look for service-line charge/claim detail. The documented Production Summary is a summary view, not confirmation of a charge-detail export menu.", "For original 837P batches, ask the claims/billing administrator or clearinghouse for the submitted professional-claim archive; use detailed CSV/Excel instead if that archive is unavailable."],
    ar_aging: ["Look in PM financial reporting for insurance A/R or aging by payer. ModMed documents financial dimensions and claim-status reporting; the exact aging export report and its filters still need review."],
    denial_report: ["ModMed documents a Claim Status Sorter with denied statuses. Ask the billing administrator for a historical, service-line denial export rather than assuming the status chart can provide the required columns."],
  },
  Nextech: {
    remittance: ["Use the billing/payment workspace in your Nextech PM product (not a clinical-only login). Ask for ERA/remittance downloads or a service-line payment/adjustment report; labels vary across Nextech products.", "If the raw 835 is not downloadable, request it from the practice's clearinghouse or Nextech billing/RCM contact. Public documentation does not confirm a universal raw-file export menu."],
    claims: ["Open the PM reporting/analytics area and search for charge detail or charges by service date. These are suggested search terms, not confirmed Nextech menu names.", "Ask your billing administrator/clearinghouse for original submitted 837P batches if needed; otherwise choose the detailed charge export with the columns below."],
    ar_aging: ["In the PM financial-reporting area, search for insurance aged receivables / A/R aging by payer. Confirm the as-of date and available age buckets with your Nextech administrator."],
    denial_report: ["Ask the billing administrator for the denial/claim-status detail report or denial worklist export. Confirm whether it covers all historical denied lines or only currently open items."],
  },
  athenahealth: {
    remittance: ["Open Reports → Report Library with financial/billing reporting access. Search the available reports for payments, remittance or ERA detail; report names and access depend on your athenaOne configuration.", "For original 835 files, ask your athena billing administrator/support whether your account supports download, or request the files from your clearinghouse. Do not assume a universal Remittance → ERA Files menu."],
    claims: ["Open Reports → Report Library. Use the Financial or Billing Operations reports, or a saved Report Builder report, to find service-line charge/claim detail. Confirm the actual report and columns with your administrator.", "Original outbound 837P files may require billing/support or clearinghouse access. A line-level charge-detail CSV/Excel export is the alternative."],
    ar_aging: ["Open Reports → Report Library and search the Financial reports for insurance A/R aging. Check department/provider access: athena reports respect those permissions, so a limited login may export only part of the practice.", "For a report scheduled or run offline, retrieve its completed results from the Report Inbox; confirm the aging date before downloading."],
    denial_report: ["Open Reports → Report Library and look in Billing Operations for denial/claim-activity detail, or ask your administrator for a saved report with denial reason codes. The exact report is pending review.", "If only an open worklist is available, disclose that limitation and use original 835 data for historical payer adjudication detail."],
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
  return kind && where ? { ...common[kind], where, kind } : null;
}