// Synthetic offline comparison; summary database inserts are performed only after completion.
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { chartToolRequest, chartToolText, chartOutputWithRepair, untrustedAiData, aiFailureCode } from "../src/lib/ai-output";
import { claudeFetch } from "../src/backend/fns/_shared/claude-retry.server";
import { evidenceFound } from "../src/backend/fns/chart-review.server";
import { syntheticClinicalNote } from "./tier2-regression-set";
import { acquireComparisonLock } from "./tier2-chunks";
import { patientStatus } from "../src/lib/patient-status";
import { exactScore, type ExactExpected, type ExactReview } from "./tier2-exact-score";
import { chartV5OutputSchema, chartV5ToolRequest, eligibleDocumentationFlags } from "../src/lib/chart-review-v5";

const key = process.env.ANTHROPIC_API_KEY;
if (!key) throw new Error("DIRECT_CLAUDE_NOT_CONFIGURED");
const prompts = JSON.parse(readFileSync(process.env.COMPARISON_PROMPTS ?? "/tmp/tier2-exact/prompts.json", "utf8")) as
  { id: string; version: number; model: string; body: string; body_md5: string }[];
for (const p of prompts) if (createHash("md5").update(p.body).digest("hex") !== p.body_md5) throw new Error("PROMPT_DRIFT");
const bytes = readFileSync("docs/tier2_regression_set_v2.json");
const set = JSON.parse(bytes.toString()) as { cases: { claim: string; billed: unknown[]; note_text: string; expected: ExactExpected }[] };
const corrected = process.env.COMPARISON_EXPECTED ? JSON.parse(readFileSync(process.env.COMPARISON_EXPECTED, "utf8")) as typeof set : null;
if (corrected && (corrected.cases.length !== 204 || corrected.cases.some((c, i) => c.claim !== set.cases[i].claim || c.note_text !== set.cases[i].note_text || JSON.stringify(c.billed) !== JSON.stringify(set.cases[i].billed)))) throw new Error("ANSWER_INPUT_DRIFT");
if (set.cases.length !== 204 || set.cases.some((c) => !c.note_text.includes("SYNTHETIC TEST RECORD - FICTIONAL PATIENT - NOT REAL PHI"))) throw new Error("FIXTURE_INVALID");
const file = process.env.COMPARISON_RESULTS ?? "docs/regression_results_2026-11-11.json";
const keepQuotes = process.env.COMPARISON_KEEP_QUOTES === "synthetic-only";
const hash = createHash("sha256").update(bytes).digest("hex");
const identity = { fixture_hash: hash, prompt_hash: createHash("sha256").update(JSON.stringify(prompts)).digest("hex"),
  contract_hash: createHash("sha256").update(readFileSync(process.env.CONTRACT_FILE ?? "src/lib/ai-output.ts")).digest("hex"),
  scorer_version: "exact-v2-variance-overcode-20261111", order: set.cases.map((c) => c.claim) };
if (corrected) Object.assign(identity, { expected_hash: createHash("sha256").update(readFileSync(process.env.COMPARISON_EXPECTED ?? "")).digest("hex") });
type Row = { version: number; model: string; index: number; case_id: string; expected: ExactExpected;
  returned: { em: ExactReview["em_review"]; procedures: ExactReview["procedure_review"]; modifiers: ExactReview["modifier_review"]; documentation_gaps?: unknown[]; raw_documentation_gaps?: unknown[] } | null;
  score: ReturnType<typeof exactScore>; evidence_failures: string[]; failure: string | null;
  input_tokens: number; output_tokens: number; usage_complete: boolean; duration_ms: number; repaired: boolean };
type Attempt = { version: number; index: number; status: string; input_tokens: number | null; output_tokens: number | null };
let result: { identity: typeof identity; cases: Row[]; attempts: Attempt[]; summaries: unknown[]; status: string };
try { result = JSON.parse(readFileSync(file, "utf8")); }
catch { result = { identity, cases: [], attempts: [], summaries: [], status: "INCOMPLETE" }; }
if (JSON.stringify(result.identity) !== JSON.stringify(identity)) throw new Error("RESUME_DRIFT");
const save = () => { writeFileSync(`${file}.tmp`, JSON.stringify(result, null, 2)); renameSync(`${file}.tmp`, file); };
const release = acquireComparisonLock("/tmp/revlens-direct-regression.lock");
const version = Number(process.env.COMPARISON_VERSION ?? 1);
const prompt = prompts.find((p) => p.version === version);
if (!prompt) throw new Error("VERSION_INVALID");
const responseSchema = z.object({ content: z.unknown(), usage: z.object({ input_tokens: z.number().int().nonnegative(), output_tokens: z.number().int().nonnegative() }) });
try {
  if (result.attempts.some((a) => a.status === "started" || a.status === "unknown")) throw new Error("INTERRUPTED_BILLING_UNKNOWN");
  if (result.cases.some((r) => /HTTP_(401|402|403|429)/.test(r.failure ?? ""))) throw new Error("PROVIDER_ACCESS_BLOCKED");
  const startedChunk = Date.now(); let completed = 0;
  for (let index = 0; index < set.cases.length; index++) {
    if (result.cases.some((r) => r.version === version && r.index === index)) continue;
    if (completed >= 30 || Date.now() - startedChunk > 310000) break;
    const c = set.cases[index]; const note = syntheticClinicalNote(c.note_text);
    const encounter = `synthetic-${index + 1}`;
    let review: ExactReview | null = null; let failure: string | null = null;
    let flags: unknown[] = [], rawFlags: unknown[] = [];
    let input = 0, output = 0, usageComplete = true, repaired = false;
    const started = Date.now();
    try {
      review = await chartOutputWithRepair(async (repair) => {
        repaired ||= repair;
        const request = version === 5 ? chartV5ToolRequest : chartToolRequest;
        const body = JSON.stringify(request(prompt.model, prompt.body,
          untrustedAiData({ facts: { specialty: "Dermatology", synthetic: true, patient_status: patientStatus(c.billed) }, billed_lines: c.billed,
            ncci_edits: [], encounter_id: encounter, chart_note: note }) +
          (repair ? "\nPrevious response failed schema validation. Return the complete tool schema with the exact encounter_id." : "")));
        const tracked: typeof fetch = async (url, init) => {
          const attempt: Attempt = { version, index, status: "started", input_tokens: null, output_tokens: null };
          result.attempts.push(attempt); save();
          try {
            const response = await fetch(url, init);
            if (!response.ok) {
              attempt.status = response.status < 500 ? "rejected" : "unknown";
              if (response.status >= 500) usageComplete = false;
              save(); return response;
            }
            const data = responseSchema.parse(await response.clone().json());
            input += data.usage.input_tokens; output += data.usage.output_tokens;
            attempt.input_tokens = data.usage.input_tokens; attempt.output_tokens = data.usage.output_tokens;
            attempt.status = "received"; save(); return response;
          } catch (error) { attempt.status = "unknown"; usageComplete = false; save(); throw error; }
        };
        const response = await claudeFetch(tracked, "https://api.anthropic.com/v1/messages", {
          method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body,
        }, AbortSignal.timeout(120000));
        const outputText = chartToolText(responseSchema.parse(await response.json()).content);
        if (version === 5) {
          const candidate = chartV5OutputSchema.parse(JSON.parse(outputText));
          rawFlags = candidate.documentation_gaps;
          flags = eligibleDocumentationFlags(candidate.documentation_gaps, candidate, note,
            (c.billed as { cpt: string }[]).map((line) => line.cpt));
          return JSON.stringify({ ...candidate, documentation_gaps: flags.map((flag) => (flag as { detail: string }).detail) });
        }
        const legacy = JSON.parse(outputText);
        rawFlags = flags = Array.isArray(legacy.documentation_gaps) ? legacy.documentation_gaps : [];
        return outputText;
      }, encounter);
    } catch (error) { failure = aiFailureCode(error); }
    const evidence: string[] = [];
    if (review) {
      const em = review.em_review;
      if (em && [em.mdm.problems.evidence, em.mdm.data.evidence, em.mdm.risk.evidence].some((q) => !evidenceFound(q, note))) evidence.push("em_review");
      for (const [kind, items] of [["procedure", review.procedure_review], ["modifier", review.modifier_review], ["diagnosis", review.diagnosis_review]] as const)
        items.forEach((item, i) => { if (!evidenceFound(item.evidence, note)) evidence.push(`${kind}:${i}`); });
    }
    // synthetic-only: keepQuotes retains model evidence for this fictional set; otherwise persist codes/counters only, never evidence quotes, rationale or note text.
    const returned = review && keepQuotes ? { em: review.em_review, procedures: review.procedure_review, modifiers: review.modifier_review, diagnoses: review.diagnosis_review } as never : review ? { em: review.em_review ? { ...review.em_review, rationale: "", mdm: { ...review.em_review.mdm,
      problems: { ...review.em_review.mdm.problems, evidence: "" }, data: { ...review.em_review.mdm.data, evidence: "" }, risk: { ...review.em_review.mdm.risk, evidence: "" } } } : null,
      procedures: review.procedure_review.map((p) => ({ ...p, evidence: "", rationale: "" })),
      modifiers: review.modifier_review.map((m) => ({ ...m, evidence: "", reason: "" })) } : null;
    if (returned && process.env.COMPARISON_KEEP_FLAGS === "synthetic-only") Object.assign(returned, { documentation_gaps: flags, raw_documentation_gaps: rawFlags });
    const expected = corrected?.cases[index].expected ?? c.expected;
    result.cases.push({ version, model: prompt.model, index, case_id: c.claim, expected, returned,
      score: exactScore(expected, review), evidence_failures: evidence, failure, input_tokens: input,
      output_tokens: output, usage_complete: usageComplete, duration_ms: Date.now() - started, repaired });
    save(); completed++;
    console.log(JSON.stringify({ version, completed: result.cases.filter((r) => r.version === version).length, case_id: c.claim, failure, evidence_failures: evidence.length }));
    if (failure && (/HTTP_(401|402|403|429)/.test(failure) || result.cases.filter((r) => r.version === version && r.failure).length > 20)) break;
  }
  result.status = new Set(result.cases.map((r) => `${r.version}:${r.index}`)).size === (process.env.COMPARISON_RESULTS ? 204 : 408) ? "COMPLETE" : "INCOMPLETE"; save();
} finally { release(); }