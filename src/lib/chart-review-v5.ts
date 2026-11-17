import { z } from "zod";
import { chartOutputSchema, chartToolRequest, toolSchema } from "./ai-output";

export const documentationFlagSchema = z.object({
  category: z.enum(["missing signature", "missing time", "missing MDM element", "missing modifier support", "missing procedure detail", "other"]),
  detail: z.string().min(1).max(12000),
  evidence: z.string().min(1).max(12000),
}).strict();
export type DocumentationFlag = z.infer<typeof documentationFlagSchema>;
export const chartV5OutputSchema = chartOutputSchema.extend({
  documentation_gaps: z.array(documentationFlagSchema).max(200),
});

export const V5_DOCUMENTATION_RULES = `Additional documentation rules (v5; these do not change coding thresholds):
1. Documented total clinician time on the date of service is sufficient for time-based E/M. Do not require minutes per activity, itemized time, or a time breakdown. Retain exclusions for staff time and separately billed procedure time and the requirement for a separately identifiable E/M service.
2. When total time supports time-based E/M, do not flag absent or low MDM, missing MDM elements, or lack of prescription/data work. Do not require both time and MDM. If total time is below a billed code's threshold, report the coding variance once in em_review, not as a documentation gap.
3. Do not warn that patient status is unknown, ambiguous, or missing. Warn only if an explicit new/established statement in the clinical note contradicts the billed E/M code family. Preserve the supplied facts for code selection.
4. Never repeat an E/M, procedure, modifier, or diagnosis coding finding as a documentation flag. A missing billed modifier, unsupported CPT/units, code threshold mismatch, or diagnosis specificity finding belongs in its coding review only. A missing supporting description is a documentation flag only when it is a distinct missing fact, not a restatement of that coding finding.
5. documentation_gaps contains typed objects, never strings: {category, detail, evidence}. Category must be exactly one of: missing signature, missing time, missing MDM element, missing modifier support, missing procedure detail, other. Quote exact note evidence; never invent missing facts. Use missing time only when time is needed to support E/M and neither sufficient total time nor sufficient MDM is documented. Use missing MDM element only when MDM is needed and a required element is absent, not when time supports E/M. Return [] if no actionable documentation defect remains. A blank signature/authentication is a missing signature flag; do not require a named synthetic signer. Do not flag optional detail merely because it could be more detailed.
6. Destruction codes 17000/17003/17004: 17000 covers the first lesion; 17003 is one unit per additional lesion, lesions 2 to 14 (at most 13 units); 15 or more lesions are coded 17004 instead of 17000 and 17003. Count only lesions the note clearly documents as a number or a list. If the note documents one lesion, supported 17003 units are 0. If the lesion count is unclear, support no 17003 units and add one documentation flag with category missing procedure detail.`;

/** Candidate-only boundary; no active worker imports this contract. */
export function chartV5ToolRequest(model: string, system: string, user: string) {
  const request = chartToolRequest(model, system, user);
  return { ...request, tools: [{ ...request.tools[0], input_schema: toolSchema(z.toJSONSchema(chartV5OutputSchema)) }] };
}

/** Remove forbidden documentation restatements without changing any coding result. */
export function eligibleDocumentationFlags(
  flags: DocumentationFlag[],
  review: z.infer<typeof chartV5OutputSchema>,
  note: string,
  billedCodes: string[],
) {
  const em = review.em_review;
  const timeSupported = em?.method_used === "time" && em.time_documented_minutes !== null;
  const noteStatus = /\b(?:new patient|patient is new)\b/i.test(note) ? "new"
    : /\b(?:established patient|patient is established)\b/i.test(note) ? "established" : null;
  const billedStatus = billedCodes.some((code) => /^9920[2-5]$/.test(code)) ? "new"
    : billedCodes.some((code) => /^9921[2-5]$/.test(code)) ? "established" : null;
  const codingReasons = [em?.rationale, ...review.procedure_review.map((p) => p.rationale),
    ...review.modifier_review.map((m) => m.reason)].filter((r): r is string => !!r);
  return flags.filter((flag) => {
    if (/minutes? per activity|per-activity|itemiz(?:ed|ation).*time|time.*(?:breakdown|itemiz)|breakdown.*(?:time|minutes)/i.test(flag.detail)) return false;
    if (timeSupported && ["missing time", "missing MDM element"].includes(flag.category)) return false;
    if (/patient.{0,20}status|new.{0,12}established|established.{0,12}new/i.test(flag.detail)
      && !(noteStatus && billedStatus && noteStatus !== billedStatus)) return false;
    if (codingReasons.includes(flag.detail)) return false;
    if (/modifier\s*25.{0,30}(?:missing|not appended)|(?:missing|not appended).{0,30}modifier\s*25|time.{0,50}(?:threshold|does not meet)|(?:overcod|undercod|unsupported (?:code|cpt|units))/i.test(flag.detail)) return false;
    return true;
  });
}