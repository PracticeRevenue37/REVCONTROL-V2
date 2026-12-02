export type DenialActionKind = "Appeal" | "Corrected claim" | "Adjustment required" | "Bill patient" | "Needs review";
export interface DenialActionRecommendation {
  action: DenialActionKind;
  tone: "blue" | "amber" | "red" | "gray";
  reason: string;
}
export interface DenialActionInput {
  carc?: string | null;
  category?: string | null;
  appeal_deadline?: string | null;
  verified_appeal_deadline?: string | null;
  verified_filing_deadline?: string | null;
  modifiers?: string | string[] | null;
  has_timely_filing_proof?: boolean | null;
  submission_proof_verified?: boolean | null;
  signed_waiver_verified?: boolean | null;
  payer_type?: string | null;
  today?: string;
}
const CORRECTED = new Set(["4", "5", "6", "7", "8", "9", "10", "11", "12", "16", "146", "147", "181", "182", "226", "227", "252", "B7", "M76"]);
/** Evidence-based guidance only; neither legacy dates nor checked attachments verify evidence. */
export function recommendVerifiedDenialAction(input: DenialActionInput): DenialActionRecommendation {
  const carc = (input.carc ?? "").trim().toUpperCase().replace(/^(?:CO|PR|OA|PI)[-\s]*/, "");
  const category = (input.category ?? "").toLowerCase();
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const validDate = (d: string | null | undefined) => d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  const appeal = validDate(input.verified_appeal_deadline);
  const filing = validDate(input.verified_filing_deadline);
  const proof = input.submission_proof_verified;
  const result = (action: DenialActionKind, reason: string): DenialActionRecommendation => ({ action, reason, tone: action === "Adjustment required" ? "red" : action === "Appeal" ? "blue" : action === "Needs review" ? "gray" : "amber" });
  // Coverage verification is not recorded by the current evidence RPC.
  if (carc === "27") return result("Needs review", "Verify coverage; bill the correct payer or the patient.");
  if (appeal && appeal < today) return result("Adjustment required", "The verified appeal deadline has expired.");
  if (filing && filing < today && proof === false) return result("Adjustment required", "The verified filing deadline has expired and submission proof is verified absent.");
  const mods = (Array.isArray(input.modifiers) ? input.modifiers : (input.modifiers ?? "").split(/[\s,/-]+/)).map(m => m.trim().toUpperCase());
  const ga = input.payer_type === "medicare" && mods.includes("GA");
  if (["96", "204"].includes(carc) || category === "non_covered") {
    if (ga && input.signed_waiver_verified === false) return result("Needs review", "The recorded waiver evidence conflicts with the traditional Medicare GA modifier.");
    const waiver = input.signed_waiver_verified ?? (ga ? true : null);
    if (waiver === true) return result("Bill patient", "A signed waiver is verified for this non-covered service.");
    if (waiver === false) return result("Adjustment required", "The non-covered service has no signed waiver, verified by the practice.");
    return result("Needs review", "Verify the signed waiver before choosing an action.");
  }
  if (CORRECTED.has(carc) || category === "missing_info") {
    if (!filing || proof == null) return result("Needs review", "Verify the filing deadline and submission proof before correcting the claim.");
    if (filing < today) return result("Needs review", "The filing window has expired; verify an applicable correction or appeal window.");
    return result("Corrected claim", "Required claim information or coding needs correction within the verified filing window.");
  }
  if (!appeal) return result("Needs review", "Verify the payer appeal deadline before choosing an action.");
  if (carc === "29" || category === "timely_filing") {
    if (proof !== true) return result("Needs review", "A timely-filing appeal requires verified proof of submission.");
    return result("Appeal", "Submission proof is verified and the verified appeal window is open.");
  }
  if (["medical_necessity", "prior_auth", "coding_bundling"].includes(category) || ["50", "197", "15", "97", "59"].includes(carc)) return result("Appeal", "The denial supports an appeal within the verified open appeal window.");
  return result("Needs review", "Verify the denial basis and supporting evidence before choosing an action.");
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

  if (carc === "27") return {
    action: "Needs review",
    tone: "gray",
    reason: "Verify coverage; bill the correct payer or the patient.",
  };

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
      reason: CORRECTED_CLAIM_CARCS[carc] ?? "Verify the coding information.",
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