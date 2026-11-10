// bun tools/tier2_model_compare.ts   — run only after approval ("key saved").
// Compares chart-review models on the 20 SYNTHETIC Tier 2 notes (tests/fixtures/tier2_2e95da86_notes.json,
// answers from docs/tier2_expected.json). Sends synthetic note text only; writes nothing to the database.
// Env: ANTHROPIC_API_KEY, PROMPT_FILE (text of the chart_review prompt body; identical in v1 and v2),
//      optional MODELS (comma list; default is the shared execution model).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { passes, score, type Review } from "./ai_regression_score";
import { DEFAULT_ANTHROPIC_MODEL } from "../src/backend/fns/_shared/ai-models";

type SyntheticEncounter = { id: string; note: string; billed_lines: { cpt: string }[] };

const key = process.env.ANTHROPIC_API_KEY ?? "",
  promptFile = process.env.PROMPT_FILE ?? "";
if (!key || !promptFile) {
  console.error("SKIPPED: set ANTHROPIC_API_KEY and PROMPT_FILE.");
  process.exit(1);
}
const system = readFileSync(promptFile, "utf8");
const set = JSON.parse(
  readFileSync(
    join(import.meta.dir, "..", "tests", "fixtures", "tier2_2e95da86_notes.json"),
    "utf8",
  ),
);
const models = (process.env.MODELS ?? DEFAULT_ANTHROPIC_MODEL)
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const userMessage = (e: SyntheticEncounter) =>
  [
    `Encounter facts: ${JSON.stringify({ specialty: "Dermatology", synthetic: true })}`,
    `Billed lines: ${JSON.stringify(e.billed_lines)}`,
    "Applicable NCCI edits for these codes: []",
    `encounter_id: ${e.id}`,
    "Chart note:",
    "<<<",
    e.note,
    ">>>",
  ].join("\n");

async function review(
  model: string,
  e: SyntheticEncounter,
): Promise<{ review: Review | null; error?: string }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 3000,
        temperature: 0,
        system,
        messages: [{ role: "user", content: userMessage(e) }],
      }),
    });
    if (r.status === 429 || r.status >= 500) {
      await new Promise((s) => setTimeout(s, 5000 * (attempt + 1)));
      continue;
    }
    if (!r.ok) return { review: null, error: `HTTP ${r.status}` }; // status only; never echo the body
    const text = ((await r.json()).content ?? [])
      .filter((c: { type: string; text: string }) => c.type === "text")
      .map((c: { type: string; text: string }) => c.text)
      .join("");
    const m = text.match(/\{[\s\S]*\}/);
    try {
      return { review: m ? JSON.parse(m[0]) : null, error: m ? undefined : "no JSON" };
    } catch {
      return { review: null, error: "bad JSON" };
    }
  }
  return { review: null, error: "retries exhausted" };
}

let allOk = true;
for (const model of models) {
  const cases = [];
  for (const e of set.encounters) {
    const billedEm =
      e.billed_lines.map((l: { cpt: string }) => l.cpt).find((c: string) => /^992\d\d$/.test(c)) ??
      null;
    const { review: rv, error } = await review(model, e);
    if (error) console.log(`  ${model} ${e.claim_number}: ${error}`);
    cases.push({ expected: e.expected, billedEm, review: rv });
  }
  const s = score(cases),
    ok = passes(s, set.targets);
  allOk &&= ok;
  console.log(
    `${model}: ${ok ? "PASS" : "FAIL"} — E/M ${s.em_pct}% (${s.em}, target ${set.targets.em_pct}%), procedures ${s.procedure_pct}% (${s.procedures}, target ${set.targets.procedure_pct}%), failed calls ${s.failed_cases}`,
  );
}
process.exit(allOk ? 0 : 1);
