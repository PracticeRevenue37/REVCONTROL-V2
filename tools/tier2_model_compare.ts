// Offline synthetic comparison only; no database writes, promotion or report publishing.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { detection, p95 } from "./chart-comparison-metrics";
import {
  comparisonPromptsSchema,
  regressionSetSchema,
  syntheticClinicalNote,
} from "./tier2-regression-set";
import {
  AI_DATA_POLICY,
  CHART_JSON_INSTRUCTIONS,
  chartOutputWithRepair,
  aiFailureCode,
} from "../src/lib/ai-output";

const key = process.env.ANTHROPIC_API_KEY;
const snapshot = process.env.PROMPT_SNAPSHOTS;
if (!key || !snapshot) throw new Error("Secure key and exact prompt snapshots required");
const prompts = comparisonPromptsSchema.parse(JSON.parse(readFileSync(snapshot, "utf8")));
if (
  prompts[0].version !== 1 ||
  prompts[0].model !== "claude-sonnet-4-5" ||
  prompts[1].version !== 4 ||
  prompts[1].model !== "claude-sonnet-5-5"
)
  throw new Error("Exact v1/v4 models required");
for (const p of prompts)
  if (createHash("md5").update(p.body).digest("hex") !== p.body_md5 || p.body !== prompts[0].body)
    throw new Error("Prompt snapshot drift");
const source = readFileSync(new URL("../docs/tier2_regression_set.json", import.meta.url));
const set = regressionSetSchema.parse(JSON.parse(source.toString()));
const outputPath = process.env.COMPARISON_OUTPUT ?? "/tmp/tier2-comparison.json";
const providerResponse = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  usage: z
    .object({
      input_tokens: z.number().int().nonnegative(),
      output_tokens: z.number().int().nonnegative(),
    })
    .optional(),
});
const prices = process.env.MODEL_PRICES
  ? z
      .record(
        z.string(),
        z.object({
          input: z.number().nonnegative(),
          output: z.number().nonnegative(),
          source: z.string().url(),
        }),
      )
      .parse(JSON.parse(readFileSync(process.env.MODEL_PRICES, "utf8")))
  : {};
const start = Number(process.env.CASE_START ?? 0);
const end = Math.min(Number(process.env.CASE_END ?? 204), 204);
if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end)
  throw new Error("Invalid case bounds");
const existing =
  process.env.RESUME_COMPARISON === "yes"
    ? (JSON.parse(readFileSync(outputPath, "utf8")) as {
        cases: {
          version: number;
          index: number;
          expected: Record<string, boolean>;
          predicted: Record<string, boolean>;
          duration_ms: number;
          failure: string | null;
          repaired: boolean;
          input_tokens: number;
          output_tokens: number;
          usage_complete: boolean;
        }[];
      })
    : { cases: [] };
const result = {
  fixture_sha256: createHash("sha256").update(source).digest("hex"),
  promotion: false,
  cases: existing.cases,
  results: [] as unknown[],
};
for (const prompt of prompts) {
  let terminal = false;
  for (let index = start; index < end; index++) {
    if (result.cases.some((c) => c.version === prompt.version && c.index === index)) continue;
    const c = set.cases[index];
    const encounterId = `synthetic-${index + 1}`;
    let input = 0,
      output = 0,
      complete = true,
      repaired = false,
      failure: string | null = null;
    const started = performance.now();
    let review: Awaited<ReturnType<typeof chartOutputWithRepair>> | null = null;
    try {
      review = await chartOutputWithRepair(async (repair) => {
        repaired ||= repair;
        const response = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          signal: AbortSignal.timeout(120000),
          headers: {
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: prompt.model,
            max_tokens: 3000,
            temperature: 0,
            system: `${prompt.body}\n\n${AI_DATA_POLICY}\n\n${CHART_JSON_INSTRUCTIONS}`,
            messages: [
              {
                role: "user",
                content: `Encounter facts: {"specialty":"Dermatology","synthetic":true}\nBilled lines: ${JSON.stringify(c.billed)}\nApplicable NCCI edits for these codes: []\nencounter_id: ${encounterId}\nChart note:\n<<<\n${syntheticClinicalNote(c.note_text)}\n>>>${repair ? "\nThe previous response failed schema validation. Re-evaluate the same data and return complete schema-valid JSON with the exact encounter_id." : ""}`,
              },
            ],
          }),
        });
        if (!response.ok) throw new Error(`HTTP_${response.status}`);
        const data = providerResponse.parse(await response.json());
        if (data.usage) {
          input += data.usage.input_tokens;
          output += data.usage.output_tokens;
        } else complete = false;
        return data.content
          .filter((x) => x.type === "text")
          .map((x) => x.text ?? "")
          .join("");
      }, encounterId);
    } catch (error) {
      failure = aiFailureCode(error);
      if (failure !== "SCHEMA_INVALID") terminal = true;
    }
    result.cases.push({
      version: prompt.version,
      index,
      expected: c.expected,
      predicted: {
        overcoded_em: review?.em_review?.variance === "overcode",
        undercoded_em: review?.em_review?.variance === "undercode",
        unsupported_mod25: !!review?.modifier_review.some(
          (m) =>
            m.modifier === "25" &&
            !m.supported &&
            c.billed.some((l) => l.cpt === m.cpt && l.modifiers.includes("25")),
        ),
      },
      duration_ms: performance.now() - started,
      failure,
      repaired,
      input_tokens: input,
      output_tokens: output,
      usage_complete: complete,
    });
    writeFileSync(outputPath, JSON.stringify(result, null, 2));
    console.log(JSON.stringify({ version: prompt.version, completed_index: index + 1, failure }));
    if (terminal) break; // Do not replay ambiguous transport/provider failures.
  }
}
result.results = prompts.map((p) => {
  const rows = result.cases.filter((c) => c.version === p.version);
  const input = rows.reduce((n, c) => n + c.input_tokens, 0);
  const output = rows.reduce((n, c) => n + c.output_tokens, 0);
  const price = prices[p.model];
  return {
    version: p.version,
    model: p.model,
    completed_cases: rows.length,
    status: rows.length === 204 ? "COMPLETE" : "INCOMPLETE",
    invalid_after_repair: rows.filter((c) => c.failure === "SCHEMA_INVALID").length,
    failures: rows.filter((c) => c.failure !== null).length,
    repairs: rows.filter((c) => c.repaired).length,
    findings: Object.fromEntries(
      ["overcoded_em", "undercoded_em", "unsupported_mod25"].map((type) => [
        type,
        detection(rows.map((c) => ({ expected: c.expected[type], predicted: c.predicted[type] }))),
      ]),
    ),
    input_tokens: input,
    output_tokens: output,
    estimated_token_usd:
      price && rows.every((c) => c.usage_complete)
        ? (input * price.input + output * price.output) / 1e6
        : null,
    pricing_source: price?.source ?? null,
    p95_ms: p95(rows.map((c) => c.duration_ms)),
  };
});
writeFileSync(outputPath, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ results: result.results }, null, 2));
