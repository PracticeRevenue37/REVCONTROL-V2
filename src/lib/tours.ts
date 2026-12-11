/**
 * Every guided tour lives here so the wording is easy to edit.
 * A step points at an element with data-tour="<tour>" or, if that is missing,
 * at a visible button/label/heading whose text contains <text>.
 * Steps whose target is not on the page are skipped automatically.
 */
export type TourStep = { title: string; body: string; tour?: string; text?: string };
export type Tour = { id: string; name: string; steps: TourStep[] };

export const TOURS: Record<string, Tour> = {
  welcome: {
    id: "welcome",
    name: "Welcome tour",
    steps: [
      {
        title: "Your setup checklist",
        body: "These are the few things we need before your free audit. Progress saves automatically.",
        tour: "setup-progress",
      },
      {
        title: "Your next step",
        body: "Click here to jump straight to the next thing to finish.",
        tour: "next-step",
      },
      {
        title: "Upload center",
        body: "This is where you upload the reports you export from your billing system.",
        tour: "nav-upload",
      },
      {
        title: "Audits and reports",
        body: "Your finished audits and downloadable reports show up here.",
        tour: "nav-audits",
      },
      {
        title: "Need help?",
        body: "Ask Audit Guide about your setup, uploads or report. Describe the issue without patient details; screenshots are unavailable for privacy.",
        tour: "help-button",
      },
    ],
  },
  "setup-profile": {
    id: "setup-profile",
    name: "Practice profile",
    steps: [
      {
        title: "Setup steps",
        body: "These pills show each setup step. Your progress is saved, so you can leave and come back.",
        tour: "setup-steps",
      },
      {
        title: "Group NPI",
        body: "Type your group NPI here (the 10-digit practice ID number).",
        text: "Group NPI",
      },
      {
        title: "Tax ID last 4",
        body: "Only the last 4 digits of your Tax ID. We never need the full number.",
        text: "Tax ID",
      },
      {
        title: "Your billing system",
        body: "Pick the software you bill in, so we can show the right export steps.",
        text: "PM system",
      },
      { title: "Save", body: "Click Save to store your profile and move on.", text: "Save" },
    ],
  },
  "setup-providers": {
    id: "setup-providers",
    name: "Providers",
    steps: [
      {
        title: "Add a provider",
        body: "Add everyone who bills under your practice, or skip this step and we add providers from your claim files.",
        text: "Add provider",
      },
      {
        title: "Provider NPI",
        body: "The 10-digit number from NPPES (the national provider registry).",
        text: "NPI",
      },
      {
        title: "Specialty",
        body: "Choose what this provider mainly does. It helps us compare fairly.",
        text: "Specialty",
      },
      {
        title: "Main payers",
        body: "Add your main insurance companies. If you skip this, we add them from your uploads.",
        text: "Main payers",
      },
      {
        title: "Continue",
        body: "When you are done, click here to go to the next step.",
        tour: "step-continue",
      },
    ],
  },
  baa: {
    id: "baa",
    name: "Business Associate Agreement",
    steps: [
      {
        title: "Read the agreement",
        body: "This is the privacy agreement (BAA) we sign before you share any data. Scroll to read it.",
        tour: "baa-text",
      },
      {
        title: "Your full name",
        body: "Type your name exactly as you would sign it.",
        text: "Your full name",
      },
      { title: "Your title", body: "For example Practice Manager or Owner.", text: "Title" },
      {
        title: "Agree",
        body: "Tick this box to confirm you have read and agree.",
        tour: "baa-agree",
      },
      { title: "Sign", body: "Click to sign. Uploads also require the upload switch to be open for your practice.", text: "I Agree" },
    ],
  },
  upload: {
    id: "upload",
    name: "Upload center",
    steps: [
      {
        title: "Upload checklist",
        body: "Items 1 to 3 are required. The rest unlock extra findings.",
        text: "Upload checklist",
      },
      {
        title: "Report type",
        body: "Leave this on Detect automatically. We figure out what each file is.",
        text: "Report type",
      },
      {
        title: "Drop your files",
        body: "Drag files here or click to choose. CSV, Excel, 835/837P or ZIP all work.",
        tour: "dropzone",
      },
      {
        title: "Connect my system",
        body: "Rather not export by hand? Ask us to connect to your system or do it with you.",
        text: "Connect my system",
      },
      {
        title: "File status",
        body: "Each file shows Ready, Needs mapping (we need help reading columns) or Failed.",
        text: "Your files",
      },
      {
        title: "Retry or remove",
        body: "Use Retry if a file failed, or the bin icon to remove a file and its rows.",
        tour: "file-actions",
      },
    ],
  },
  "column-map": {
    id: "column-map",
    name: "Match columns",
    steps: [
      {
        title: "Required fields",
        body: "Each row is one column from your file. Required ones are marked.",
        tour: "map-fields",
      },
      {
        title: "Pick the matching column",
        body: "Choose which of our fields this column holds, or leave it ignored.",
        tour: "map-select",
      },
      {
        title: "Save and process",
        body: "Click here and we will read the file again with your choices.",
        text: "Save mapping",
      },
    ],
  },
  questionnaire: {
    id: "questionnaire",
    name: "Workflow questions",
    steps: [
      {
        title: "Workflow questions",
        body: "About how your front desk and billing team work. About 3 minutes.",
        tour: "question-first",
      },
      {
        title: "Pick an answer",
        body: "Choose the option closest to what really happens. There is no wrong answer.",
        tour: "question-options",
      },
      { title: "Save answers", body: "Click to save. You can change answers later.", text: "Save" },
    ],
  },
  run: {
    id: "run",
    name: "Run your audit",
    steps: [
      {
        title: "Anything missing?",
        body: "If you see a warning, finish those items first.",
        tour: "run-warning",
      },
      {
        title: "Run my audit",
        body: "Click to start. Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day. We email you when it is ready.",
        text: "Run my audit",
      },
    ],
  },
  report: {
    id: "report",
    name: "Your report",
    steps: [
      {
        title: "The headline number",
        body: "Money we estimate your practice could recover.",
        tour: "report-headline",
      },
      {
        title: "Your score",
        body: "A quick health score. Higher is better.",
        tour: "report-score",
      },
      {
        title: "Report sections",
        body: "Switch between sections like denials (rejected claims) and underpayments.",
        tour: "tabs",
      },
      {
        title: "Fix these first",
        body: "Your top priorities, sorted by dollar impact.",
        text: "Fix these first",
      },
      {
        title: "Download PDF",
        body: "Save or print the full report to share with your team.",
        text: "Download PDF",
      },
      {
        title: "Book a review call",
        body: "Walk through the findings with our team for free.",
        text: "Book a review call",
      },
      {
        title: "Go deeper",
        body: "Our certified coders can review real chart notes for coding accuracy.",
        text: "full documentation audit",
      },
    ],
  },
  "tier2-notes": {
    id: "tier2-notes",
    name: "Chart notes",
    steps: [
      {
        title: "Sampled visits",
        body: "We picked these visits at random. We need the chart note for each.",
        tour: "tier2-table",
      },
      { title: "Upload per row", body: "Upload one note at a time from its row.", text: "Upload" },
      {
        title: "Upload many at once",
        body: "Or upload a ZIP. Name files with account number and date of service.",
        text: "Upload many notes",
      },
      {
        title: "Not available",
        body: "Can't find a note? Mark it Not available.",
        text: "Not available",
      },
      {
        title: "Start chart review",
        body: "When every row is handled, click to start the review.",
        text: "Start chart review",
      },
    ],
  },
  settings: {
    id: "settings",
    name: "Settings",
    steps: [
      {
        title: "Settings sections",
        body: "Team, Payers, Data and privacy and more are all here.",
        tour: "tabs",
      },
      {
        title: "Invite a teammate",
        body: "On the Team tab, type an email to invite someone.",
        text: "Invite by email",
      },
    ],
  },
  "qa-review": {
    id: "qa-review",
    name: "QA review",
    steps: [
      { title: "Chart note", body: "The chart note is on the left.", tour: "qa-note" },
      {
        title: "Findings",
        body: "AI findings are on the right. Keys: a accept, e edit, r reject, c complete.",
        tour: "qa-findings",
      },
      {
        title: "Complete",
        body: "Press c or click here when every finding is decided.",
        text: "Complete encounter",
      },
    ],
  },
};

const ONBOARDING: Record<string, string> = {
  profile: "setup-profile",
  providers: "setup-providers",
  baa: "baa",
  upload: "upload",
  questionnaire: "questionnaire",
  run: "run",
};

/** Which tour belongs to the page at this address (or null). */
export function tourForPath(pathname: string, search = ""): string | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/app") return "welcome";
  if (p === "/app/onboarding") {
    const step =
      new URLSearchParams(search).get("step") ??
      (typeof document !== "undefined"
        ? document.querySelector("[data-onboarding-step]")?.getAttribute("data-onboarding-step")
        : null) ??
      "profile";
    return ONBOARDING[step] ?? null;
  }
  if (p === "/app/baa") return "baa";
  if (p === "/app/upload") return "upload";
  if (/^\/app\/upload\/[^/]+\/map$/.test(p)) return "column-map";
  if (p === "/app/questionnaire") return "questionnaire";
  if (/^\/app\/audits\/[^/]+\/report$/.test(p)) return "report";
  if (/^\/app\/audits\/[^/]+\/sample$/.test(p)) return "tier2-notes";
  if (p === "/app/settings") return "settings";
  if (/^\/admin\/qa\/[^/]+$/.test(p)) return "qa-review";
  return null;
}

const key = (tourId: string, userId: string) => `tour_done_${tourId}_${userId}`;
export function isTourDone(tourId: string, userId: string) {
  try {
    return localStorage.getItem(key(tourId, userId)) === "1";
  } catch {
    return false;
  }
}
export function markTourDone(tourId: string, userId: string) {
  try {
    localStorage.setItem(key(tourId, userId), "1");
  } catch {
    /* storage unavailable */
  }
}
