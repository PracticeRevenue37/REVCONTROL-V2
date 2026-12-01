export type DenialActionKind = "Appeal" | "Corrected claim" | "Adjustment required";

export interface DenialActionRecommendation {
  action: DenialActionKind;
  tone: "blue" | "amber" | "red";
  reason: string;
}

export interface DenialActionInput {
  carc?: string | null;
  category?: string | null;
  appeal_deadline?: string | null;
  modifiers?: string | string[] | null;
  has_timely_filing_proof?: boolean | null;
  today?: string;
}

const CORRECTED_CLAIM_CARCS: Record<string, string> = {
  "4": "Procedure code conflicts with modifier — submit a corrected claim.",
  "5": "Procedure code conflicts with place of service — submit a corrected claim.",
  "6": "Procedure code conflicts with patient age — submit a corrected claim.",
  "7": "Procedure code conflicts with patient gender — submit a corrected claim.",
  "8": "Procedure code conflicts with provider type — submit a corrected claim.",
  "9": "Diagnosis conflicts with patient age — submit a corrected claim.",
  "10": "Diagnosis conflicts with patient gender — submit a corrected claim.",
  "11": "Diagnosis is inconsistent with the procedure — submit a corrected claim.",
  "12": "Diagnosis conflicts with provider type — submit a corrected claim.",
  "16": "Claim lacks required information — resubmit a corrected claim.",
  "146": "Diagnosis was invalid for the date of service — submit a corrected claim.",
  "147": "Provider negotiated rate or code issue — submit a corrected claim.",
  "181": "Procedure code invalid on date of service — submit a corrected claim.",
  "182": "Procedure modifier invalid on date of service — submit a corrected claim.",
  "226": "Information requested from the billing provider was missing — submit a corrected claim.",
  "227": "Information requested from the patient was missing — submit a corrected claim.",
  "252": "Required attachment or documentation missing — resubmit a corrected claim.",
  B7: "Provider not certified/eligible as billed — correct provider details and resubmit.",
  M76: "Missing or invalid diagnosis or condition — submit a corrected claim.",
};

function parseModifiers(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((m) => m.trim().toUpperCase()).filter(Boolean);
  return raw
    .split(/[\s,/-]+/)
    .map((m) => m.trim().toUpperCase())
    .filter(Boolean);
}

function cleanCarc(carc: string | null | undefined): string {
  return (carc ?? "")
    .trim()
    .toUpperCase()
    .replace(/^(?:CO|PR|OA|PI)[-\s]*/, "");
}

/**
 * Recommends Appeal, Corrected claim, or Adjustment required for a denied claim line.
 * Presentation guidance only; never alters audit engine math or dollar totals.
 */
export function recommendDenialAction(input: DenialActionInput): DenialActionRecommendation {
  const carc = cleanCarc(input.carc);
  const cat = (input.category ?? "").trim().toLowerCase();
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const deadline = input.appeal_deadline?.trim() ?? "";
  const pastDeadline = /^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline < today;
  const mods = parseModifiers(input.modifiers);

  if (carc === "29" && !input.has_timely_filing_proof) {
    return {
      action: "Adjustment required",
      tone: "red",
      reason: "CARC 29 past timely filing with no proof of timely submission.",
    };
  }
  if (pastDeadline) {
    return {
      action: "Adjustment required",
      tone: "red",
      reason: "Past the payer appeal deadline.",
    };
  }
  if ((carc === "96" || carc === "204") && !mods.includes("GA")) {
    return {
      action: "Adjustment required",
      tone: "red",
      reason: `CARC ${carc} non-covered service without a GA modifier (signed waiver).`,
    };
  }

  if (carc && carc in CORRECTED_CLAIM_CARCS) {
    return {
      action: "Corrected claim",
      tone: "amber",
      reason: CORRECTED_CLAIM_CARCS[carc]!,
    };
  }
  if (cat === "missing_info") {
    return {
      action: "Corrected claim",
      tone: "amber",
      reason: "Missing or incomplete claim information — resubmit a corrected claim.",
    };
  }

  if (carc === "29" && input.has_timely_filing_proof) {
    return {
      action: "Appeal",
      tone: "blue",
      reason: "Timely filing denial with proof of timely submission — submit an appeal.",
    };
  }
  if ((carc === "96" || carc === "204") && mods.includes("GA")) {
    return {
      action: "Appeal",
      tone: "blue",
      reason: `CARC ${carc} has a GA modifier on file — review coverage and appeal if covered.`,
    };
  }
  if (cat === "medical_necessity" || carc === "50") {
    return {
      action: "Appeal",
      tone: "blue",
      reason: "Medical necessity denial — appeal with supporting clinical documentation.",
    };
  }
  if (cat === "prior_auth" || carc === "197" || carc === "15") {
    return {
      action: "Appeal",
      tone: "blue",
      reason: "Authorization denial — appeal with authorization documentation.",
    };
  }
  if (cat === "coding_bundling" || carc === "97" || carc === "59") {
    return {
      action: "Appeal",
      tone: "blue",
      reason: "Bundling denial — appeal with documentation supporting a distinct service.",
    };
  }
  return {
    action: "Appeal",
    tone: "blue",
    reason: "Within the appeal window — submit an appeal with supporting records.",
  };
}