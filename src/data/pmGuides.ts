/** Step-by-step export guides per billing system. Menu names can differ by version. */
export const PM_GUIDES: Record<string, { connect: string; steps: [string, string[]][] }> = {
  "ModMed (EMA / PM)": {
    connect: "ModMed supports scheduled report exports and has a partner program.",
    steps: [
      [
        "Claims / charges",
        [
          "Open ModMed PM and go to Reports.",
          "Choose Financial > Charge Detail.",
          "Pick the last 12 months of service dates.",
          "Click Export and choose CSV or Excel.",
        ],
      ],
      [
        "Payments (ERA 835)",
        [
          "Go to Billing > ERA / Remittance.",
          "Filter by the last 12 months.",
          "Download the 835 files (ZIP is fine).",
        ],
      ],
      ["A/R aging", ["Go to Reports > A/R Aging.", "Group by payer, export as Excel."]],
    ],
  },
  Nextech: {
    connect: "Nextech can drop reports on a schedule into a secure folder.",
    steps: [
      [
        "Claims / charges",
        [
          "Open Reports > Financial.",
          "Run Charges by Date of Service for 12 months.",
          "Export to Excel.",
        ],
      ],
      [
        "Payments",
        ["Run Payments by Date, export to Excel, or download ERA files from your clearinghouse."],
      ],
      ["A/R aging", ["Run Aged Receivables by insurance, export to Excel."]],
    ],
  },
  eClinicalWorks: {
    connect: "eCW offers scheduled exports and a partner program (eCW Developer).",
    steps: [
      [
        "Claims / charges",
        ["Go to Reports > Billing > Claims.", "Set 12 months of service dates.", "Export as CSV."],
      ],
      ["Payments (ERA 835)", ["Go to Billing > ERA, download 835 files for 12 months."]],
      ["A/R aging", ["Reports > Financial > A/R Aging by Insurance, export as CSV."]],
    ],
  },
  athenahealth: {
    connect: "athenahealth has the Marketplace partner program and report scheduling.",
    steps: [
      [
        "Claims / charges",
        ["Open Report Library.", "Run the Claim Detail report for 12 months.", "Download as CSV."],
      ],
      ["Payments (ERA 835)", ["Use Remittance > ERA Files or request 835s from athena support."]],
      ["A/R aging", ["Run A/R Aging by Payer from Report Library, download CSV."]],
    ],
  },
  AdvancedMD: {
    connect: "AdvancedMD supports scheduled report exports.",
    steps: [
      ["Claims / charges", ["Reports > Financial > Charge Analysis, 12 months, export to Excel."]],
      ["Payments", ["Reports > Payments > Payment Analysis, export to Excel."]],
      ["A/R aging", ["Reports > A/R > Aging by Carrier, export to Excel."]],
    ],
  },
  "Kareo / Tebra": {
    connect: "Tebra lets you export most reports to Excel; ERA files come from the clearinghouse.",
    steps: [
      ["Claims / charges", ["Reports > Itemization of Charges, 12 months, export to Excel."]],
      ["Payments", ["Reports > Payments Summary or download ERAs, export."]],
      ["A/R aging", ["Reports > A/R Aging Summary by Insurance, export."]],
    ],
  },
  NextGen: {
    connect: "NextGen has a partner program and scheduled exports.",
    steps: [
      ["Claims / charges", ["Reports > Charges by Service Date, 12 months, export CSV."]],
      ["Payments (ERA 835)", ["Download 835 files from ERA management."]],
      ["A/R aging", ["Reports > Aging by Payer, export CSV."]],
    ],
  },
  Other: {
    connect:
      "Most systems can export to CSV or Excel. We can also do it with you on a screen-share.",
    steps: [
      [
        "Claims / charges",
        [
          "Find a charge or claim detail report.",
          "Use the last 12 months of service dates.",
          "Export to CSV or Excel.",
        ],
      ],
      ["Payments", ["Download ERA (835) files from your billing system or clearinghouse."]],
      ["A/R aging", ["Export an aging report grouped by insurance."]],
    ],
  },
};
