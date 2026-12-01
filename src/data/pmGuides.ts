import {
  BEFORE_UPLOADING_RULE,
  EXPORT_HELP,
  EXPORT_RULES,
  STANDARD_EXPORT_RULE,
  type ExportKind,
} from "./uploadHelp";

const CONNECTION_NOTES: Record<string, string> = {
  DrChrono: "DrChrono uses Change Healthcare / TriZetto (ePS backup; Carisk for workers' comp & auto) for 835/837P files.",
  "Tebra (Kareo)": "Tebra (Kareo) exports line-level reports to Excel or CSV; 835/837P files come from TriZetto.",
  AdvancedMD: "AdvancedMD supports scheduled report exports; 835/837P files come from Waystar (preferred) / Change Healthcare.",
  eClinicalWorks: "eClinicalWorks supports scheduled exports and eCW Developer; 835/837P and rejections come from Change Healthcare / TriZetto.",
  SimplePractice: "SimplePractice exports reports to CSV/Excel; 835 files come from Stedi (built in).",
  TherapyNotes: "TherapyNotes uses CLAIM.MD (built in); use our Excel or CSV templates for all reports.",
  Valant: "Valant exports Charges, Payments, A/R and Denials; rejections come from its two integrated clearinghouses.",
  "Office Ally PracticeMate": "Office Ally PracticeMate exports Charges, Payments and A/R; 835/837P come from Office Ally (built in).",
  athenahealth: "athenahealth supports report scheduling; 835/837P files come from athenahealth's own clearinghouse.",
  NextGen: "NextGen supports scheduled exports; 835/837P files come from NextGen EDI / partner.",
  CollaborateMD: "CollaborateMD exports Charges, Payments, A/R and Denials; rejections come from CollaborateMD (built in).",
  CareTracker: "CareTracker exports Charges, Payments, A/R, Rejections and Denials; 835/837P come from Secure Connect.",
  "ModMed (EMA / PM)": "ModMed supports scheduled report exports and has a partner program.",
  Nextech: "Nextech can drop reports on a schedule into a secure folder.",
  Other: "Most systems can export to CSV or Excel. We can also do it with you on a screen-share.",
};

// Unverified vendor menu names must not replace the checklist's service-line requirements.
export const PM_GUIDES: Record<string, { connect: string; steps: [string, string[]][] }> = Object.fromEntries(
  Object.entries(CONNECTION_NOTES).map(([system, connect]) => [system, {
    connect,
    steps: Object.entries(EXPORT_HELP).map(([kind, help]): [string, string[]] => [
      `${help.title} (${EXPORT_RULES[kind as ExportKind].required ? "required" : "optional"})`,
      [STANDARD_EXPORT_RULE, help.range, ...help.settings, BEFORE_UPLOADING_RULE].filter(
        (line, idx, arr) => arr.indexOf(line) === idx,
      ),
    ]),
  }]),
);
