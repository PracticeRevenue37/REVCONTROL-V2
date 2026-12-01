/** Client-downloadable upload templates. Each column names the parser field it fills; the parser
 * registers every header below as an alias, so a filled template always auto-detects. */
export const EXAMPLE_ROW_MARKER = "EXAMPLE - delete this row";

export type TemplateColumn = { header: string; field: string | null; required: boolean };
export type UploadTemplate = {
  key: string;
  type: string; // parser report type
  label: string;
  filename: string;
  columns: TemplateColumn[];
  examples: string[][]; // values per column, without the marker (added to the first cell)
  privacyNote: string;
};

const PATIENT_NOTE = "Do not add patient names, DOB or member IDs.";
export const FEE_SCHEDULE_UPLOAD_NOTE =
  "Upload your contracted rates or fee schedule (Excel or CSV). You don't need to upload the full payer contract.";
const c = (header: string, field: string | null, required = false): TemplateColumn => ({
  header,
  field,
  required,
});
const n4 = (p: string, f: string) => [1, 2, 3, 4].map((i) => c(`${p}_${i}`, `${f}_${i}`));

export const UPLOAD_TEMPLATES: UploadTemplate[] = [
  {
    key: "rejections", type: "rejection_report", label: "Rejection report", filename: "rejection-report-template", privacyNote: PATIENT_NOTE,
    columns: [c("Claim ID", "claim_number", true), c("Patient Acct #", "patient_account"), c("Payer", "payer"), c("Payer ID", "payer_id"), c("DOS", "dos"), c("Submission Date", "submitted_at"), c("Rejection Date", "rejected_at"), c("Source", "rejection_source"), c("Rejection Code", "rejection_code", true), c("Rejection Reason", "rejection_reason"), c("Billed", "billed"), c("Status", "rejection_status", true), c("Resubmission Date", "resubmitted_at"), c("Days to Resolve / Days Open", "resolution_days")],
    examples: [["EX-R001", "EXACCT001", "Example Payer", "EX001", "2026-01-05", "2026-01-06", "2026-01-07", "Clearinghouse", "A7:21", "Missing claim information", "125.00", "Fixed", "2026-01-10", "3"], ["EX-R002", "EXACCT002", "Example Payer", "EX001", "2026-01-06", "2026-01-07", "2026-01-08", "Payer", "A3:21", "Invalid claim information", "80.00", "Open", "", ""]],
  },
  {
    key: "patient_ar", type: "patient_ar", label: "Patient A/R aging", filename: "patient-ar-aging-template", privacyNote: PATIENT_NOTE,
    columns: [c("as_of_date", "as_of", true), c("patient_account", "patient_account", true), c("0_30_days", "b0_30", true), c("31_60_days", "b31_60", true), c("61_90_days", "b61_90", true), c("91_120_days", "b91_120", true), c("over_120_days", "b120", true)],
    examples: [["2026-03-31", "EXACCT001", "100.00", "50.00", "25.00", "10.00", "5.00"], ["2026-03-31", "EXACCT002", "80.00", "30.00", "0.00", "0.00", "0.00"]],
  },
  {
    key: "charges",
    type: "charge_detail",
    label: "Charge detail",
    filename: "charge-detail-template",
    privacyNote: PATIENT_NOTE,
    columns: [
      c("claim_id", "claim_number", true),
      c("line_number", "line_no", true),
      c("patient_account", "patient_account", true),
      c("date_of_service", "dos", true),
      c("rendering_npi", "rendering_npi", true),
      c("rendering_provider", "provider_name"),
      c("place_of_service", "pos"),
      c("payer_name", "payer", true),
      c("cpt_hcpcs", "cpt", true),
      ...n4("modifier", "modifier"),
      c("units", "units"),
      ...n4("icd10", "icd10"),
      c("billed_amount", "charge", true),
      c("claim_created_date", "claim_created"),
    ],
    examples: [
      ["EX-0001", "1", "EXACCT001", "2026-01-05", "1234567893", "Example Provider", "11", "Example Payer", "99213", "25", "", "", "", "1", "Z00.00", "", "", "", "125.00", "2026-01-06"],
      ["EX-0002", "1", "EXACCT002", "2026-01-06", "1234567893", "Example Provider", "11", "Example Payer", "92557", "", "", "", "", "1", "H90.3", "", "", "", "80.00", "2026-01-07"],
    ],
  },
  {
    key: "payments",
    type: "payment_detail",
    label: "Payment detail",
    filename: "payment-detail-template",
    privacyNote: PATIENT_NOTE,
    columns: [
      c("claim_id", "claim_number", true),
      c("line_number", "line_no", true),
      c("cpt_hcpcs", "cpt"),
      c("date_of_service", null),
      c("payer_name", "payer"),
      c("check_number", "check_number"),
      c("check_date", "check_date"),
      c("billed_amount", "billed"),
      c("allowed_amount", "allowed"),
      c("paid_amount", "paid", true),
      c("patient_responsibility", "patient_resp"),
      c("group_code", "group_code"),
      c("carc", "carc"),
      c("rarc", "rarc"),
      c("adjustment_amount", "adjustment_amount"),
    ],
    examples: [
      ["EX-0001", "1", "99213", "2026-01-05", "Example Payer", "EXCHK001", "2026-02-01", "125.00", "90.00", "70.00", "20.00", "CO", "45", "", "35.00"],
      ["EX-0002", "1", "92557", "2026-01-06", "Example Payer", "EXCHK001", "2026-02-01", "80.00", "60.00", "60.00", "0.00", "CO", "45", "", "20.00"],
    ],
  },
  {
    key: "ar_aging",
    type: "ar_aging",
    label: "A/R aging by payer",
    filename: "ar-aging-by-payer-template",
    privacyNote: PATIENT_NOTE,
    columns: [
      c("as_of_date", "as_of"),
      c("payer_name", "payer", true),
      c("financial_class", "financial_class"),
      c("0_30_days", "b0_30", true),
      c("31_60_days", "b31_60", true),
      c("61_90_days", "b61_90", true),
      c("91_120_days", "b91_120", true),
      c("over_120_days", "b120", true),
      c("total_balance", "balance"),
      c("claim_count", "claim_count"),
    ],
    examples: [
      ["2026-03-31", "Example Payer", "Commercial", "1000.00", "500.00", "250.00", "100.00", "50.00", "1900.00", "12"],
      ["2026-03-31", "Example Medicare", "Medicare", "800.00", "300.00", "0.00", "0.00", "0.00", "1100.00", "7"],
    ],
  },
  {
    key: "denials",
    type: "denial_report",
    label: "Denials",
    filename: "denials-template",
    privacyNote: PATIENT_NOTE,
    columns: [
      c("claim_id", "claim_number", true),
      c("line_number", "line_no", true),
      c("date_of_service", null),
      c("payer_name", "payer"),
      c("cpt_hcpcs", "cpt"),
      c("billed_amount", null),
      c("denied_amount", "amount"),
      c("group_code", "group_code"),
      c("carc", "denial_code", true),
      c("rarc", "rarc"),
      c("denial_date", "denial_date"),
      c("status", null),
    ],
    examples: [
      ["EX-0003", "1", "2026-01-07", "Example Payer", "92570", "60.00", "60.00", "CO", "97", "M15", "2026-02-02", "Open"],
      ["EX-0004", "2", "2026-01-08", "Example Payer", "99214", "150.00", "150.00", "CO", "16", "", "2026-02-03", "Open"],
    ],
  },
  {
    key: "fee_schedule",
    type: "fee_schedule",
    label: "Payer fee schedule",
    filename: "payer-fee-schedule-template",
    privacyNote: PATIENT_NOTE,
    columns: [
      c("payer_name", "payer", true),
      c("financial_class", "financial_class"),
      c("cpt_hcpcs", "cpt", true),
      c("description", "description"),
      c("contracted_allowed", "rate", true),
      c("effective_from", "effective_date"),
      c("effective_to", "effective_to"),
    ],
    examples: [
      ["Example Payer", "Commercial", "99213", "Office visit, established", "90.00", "2026-01-01", "2026-12-31"],
      ["Example Payer", "Commercial", "92557", "Comprehensive audiometry", "60.00", "2026-01-01", "2026-12-31"],
    ],
  },
  {
    key: "staff_roster",
    type: "staff_roster",
    label: "Staff roster",
    filename: "staff-roster-template",
    // Staff DOB helps exclusion screening and is employee, not patient, data.
    privacyNote: "Do not add patient details.",
    columns: [
      c("first_name", "first_name", true),
      c("last_name", "last_name", true),
      c("role", "role"),
      c("npi", "npi"),
      c("dob", "dob"),
      c("hire_date", null),
      c("status", null),
    ],
    examples: [
      ["Example", "Staffone", "Biller", "", "1980-01-01", "2024-01-15", "Active"],
      ["Example", "Stafftwo", "Audiologist", "1234567893", "1985-06-30", "2023-05-01", "Active"],
    ],
  },
];

/** Rows whose first non-empty cell starts with the marker are example rows and never stored. */
export const isExampleRow = (row: string[]) =>
  (row.find((v) => String(v ?? "").trim() !== "") ?? "")
    .toString()
    .trim()
    .toLowerCase()
    .startsWith(EXAMPLE_ROW_MARKER.toLowerCase());

export function templateRows(t: UploadTemplate): string[][] {
  return [
    t.columns.map((col) => col.header),
    ...t.examples.map((r) => [`${EXAMPLE_ROW_MARKER}: ${r[0]}`, ...r.slice(1)]),
  ];
}

export function instructionRows(t: UploadTemplate): string[][] {
  return [
    [`${t.label} template`],
    ["Rules"],
    ["Dates", "YYYY-MM-DD"],
    ["Amounts", "Plain numbers, no $ signs or commas (e.g. 1250.00)"],
    ["Formatting", "No formulas or merged cells; keep the header row exactly as provided"],
    ["Example rows", `Delete rows starting with "${EXAMPLE_ROW_MARKER}" (they are skipped if left in)`],
    ["Privacy", t.privacyNote],
    [],
    ["Column", "Required or optional"],
    ...t.columns.map((col) => [col.header, col.required ? "Required" : "Optional"]),
  ];
}
