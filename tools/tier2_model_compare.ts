// Offline SYNTHETIC ONLY. PROMPT_SNAPSHOTS must contain exact read-only v1/v3 snapshots.
// Sends no database rows; never writes regression certifications or activates prompts.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { passes, score, type Review } from "./ai_regression_score";
import { detection, p95, tokenCost } from "./chart-comparison-metrics";
import { AI_DATA_POLICY, chartOutputSchema, aiFailureCode } from "../src/lib/ai-output";

type Encounter = {
  id: string;
  note: string;
  billed_lines: { cpt: string; modifiers: string[] }[];
  expected: { em: string | null; procedures: string[] };
};
type Answer = { encounter_id: string; em_variance: string | null; modifier_25_expected: boolean };
type Prompt = { version: number; model: string; body: string; body_md5: string };
const key = process.env.ANTHROPIC_API_KEY;
const path = process.env.PROMPT_SNAPSHOTS;
if (!key || !path) throw new Error("SKIPPED: secure key and prompt snapshots required");
const prompts: Prompt[] = JSON.parse(readFileSync(path, "utf8"));
const set: {
  synthetic_data_only: boolean;
  targets: { em_pct: number; procedure_pct: number };
  encounters: Encounter[];
} = JSON.parse(
  readFileSync(new URL("../tests/fixtures/tier2_2e95da86_notes.json", import.meta.url), "utf8"),
);
const answers: { synthetic_data_only: boolean; encounters: Answer[] } = JSON.parse(
  readFileSync(new URL("../docs/tier2_expected.json", import.meta.url), "utf8"),
);
if (
  !set.synthetic_data_only ||
  !answers.synthetic_data_only ||
  set.encounters.some((e) => !e.note.startsWith("SYNTHETIC TEST DATA – NOT A REAL PATIENT"))
)
  throw new Error("BLOCKED: non-synthetic fixture");
if (prompts.length !== 2 || prompts[0].version !== 1 || prompts[1].version !== 3)
  throw new Error("BLOCKED: exact v1/v3 snapshots required");
for (const p of prompts)
  if (
    p.model !== "claude-sonnet-4-5" ||
    createHash("md5").update(p.body).digest("hex") !== p.body_md5
  )
    throw new Error("BLOCKED: snapshot drift");
const results = [];
for (const prompt of prompts) {
  const cases: {
    expected: Encounter["expected"];
    billedEm: string | null;
    review: Review | null;
  }[] = [];
  const emOver = [],
    emUnder = [],
    modifier25 = [];
  const durations: number[] = [];
  let input = 0,
    output = 0,
    usageComplete = true;
  for (const e of set.encounters) {
    const answer = answers.encounters.find((a) => a.encounter_id === e.id);
    if (!answer) throw new Error("BLOCKED: answer missing");
    const started = performance.now();
    let rv: ReturnType<typeof chartOutputSchema.parse> | null = null;
    let failure: string | null = null;
    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: AbortSignal.timeout(60000),
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: prompt.model,
          max_tokens: 3000,
          temperature: 0,
          system: `${prompt.body}\n\n${AI_DATA_POLICY}`,
          messages: [
            {
              role: "user",
              content: [
                `Encounter facts: ${JSON.stringify({ specialty: "Dermatology", synthetic: true })}`,
                `Billed lines: ${JSON.stringify(e.billed_lines)}`,
                "Applicable NCCI edits for these codes: []",
                `encounter_id: ${e.id}`,
                "Chart note:",
                "<<<",
                e.note,
                ">>>",
              ].join("\n"),
            },
          ],
        }),
      });
      if (!response.ok) throw new Error(`HTTP_${response.status}`);
      const data = (await response.json()) as {
        content: { type: string; text?: string }[];
        usage?: { input_tokens: number; output_tokens: number };
      };
      if (data.usage) {
        input += data.usage.input_tokens;
        output += data.usage.output_tokens;
      } else usageComplete = false;
      const text = data.content
        .filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join("");
      rv = chartOutputSchema.parse(JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")));
      if (rv.encounter_id !== e.id) throw new Error("SCHEMA_INVALID");
    } catch (error) {
      failure = aiFailureCode(error);
    }
    durations.push(performance.now() - started);
    const billedEm = e.billed_lines.find((l) => /^992\d\d$/.test(l.cpt))?.cpt ?? null;
    cases.push({ expected: e.expected, billedEm, review: rv });
    emOver.push({
      expected: answer.em_variance === "overcode",
      predicted: rv?.em_review?.variance === "overcode",
    });
    emUnder.push({
      expected: answer.em_variance === "undercode",
      predicted: rv?.em_review?.variance === "undercode",
    });
    const has25 = e.billed_lines.some((l) => l.modifiers.includes("25"));
    modifier25.push({
      expected: has25 && !answer.modifier_25_expected,
      predicted: !!rv?.modifier_review.some((m) => m.modifier === "25" && !m.supported && has25),
    });
    if (failure) {
      console.error(JSON.stringify({ version: prompt.version, case: cases.length, failure }));
      writeFileSync(
        process.env.COMPARISON_OUTPUT ?? "/tmp/chart-comparison.json",
        JSON.stringify(
          {
            status: "STOPPED",
            completed: results,
            version: prompt.version,
            completed_cases: cases.length,
            failure,
            input_tokens: input,
            output_tokens: output,
          },
          null,
          2,
        ),
      );
      process.exit(1);
    }
  }
  const agreement = score(cases);
  results.push({
    version: prompt.version,
    model: prompt.model,
    body_md5: prompt.body_md5,
    agreement,
    gate_pass: passes(agreement, set.targets),
    overcoded_em: detection(emOver),
    undercoded_em: detection(emUnder),
    unsupported_modifier25: detection(modifier25),
    input_tokens: input,
    output_tokens: output,
    estimated_token_usd: usageComplete ? tokenCost(input, output) : null,
    p95_ms: p95(durations),
    calls: cases.length,
  });
}
const result = {
  status: results.every((r) => r.gate_pass) ? "PASSED" : "FAILED",
  pricing_source: "https://platform.claude.com/docs/en/about-claude/pricing",
  prices_usd_per_million: { input: 3, output: 15 },
  unsupported_modifier25_limit:
    "Fixture contains zero unsupported billed modifier-25 positives; recall cannot be certified.",
  results,
};
writeFileSync(
  process.env.COMPARISON_OUTPUT ?? "/tmp/chart-comparison.json",
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
process.exit(result.status === "PASSED" ? 0 : 1);
