import { EXPORT_HELP, EXPORT_RULES, type ExportKind } from "./uploadHelp";

const CONNECTION_NOTES: Record<string, string> = {
  "ModMed (EMA / PM)": "ModMed supports scheduled report exports and has a partner program.",
  Nextech: "Nextech can drop reports on a schedule into a secure folder.",
  eClinicalWorks: "eCW offers scheduled exports and a partner program (eCW Developer).",
  athenahealth: "athenahealth has the Marketplace partner program and report scheduling.",
  AdvancedMD: "AdvancedMD supports scheduled report exports.",
  "Kareo / Tebra": "Tebra lets you export most reports to Excel; ERA files come from the clearinghouse.",
  NextGen: "NextGen has a partner program and scheduled exports.",
  Other: "Most systems can export to CSV or Excel. We can also do it with you on a screen-share.",
};

// Unverified vendor menu names must not replace the checklist's service-line requirements.
export const PM_GUIDES: Record<string, { connect: string; steps: [string, string[]][] }> = Object.fromEntries(
  Object.entries(CONNECTION_NOTES).map(([system, connect]) => [system, {
    connect,
    steps: Object.entries(EXPORT_HELP).map(([kind, help]): [string, string[]] => [
      `${help.title} (${EXPORT_RULES[kind as ExportKind].required ? "required" : "optional"})`,
      [help.range, ...help.settings],
    ]),
  }]),
);
