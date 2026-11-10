// Offline synthetic comparison only; no database writes, promotion or report publishing.
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { detection, p95 } from "./chart-comparison-metrics";
import { comparisonSeed, comparisonBatchSize, mixedCaseOrder } from "./tier2-batches";
import {
  acquireComparisonLock,
  attemptCost,
  chunkCanStart,
  unresolvedAttempt,
  type Attempt,
} from "./tier2-chunks";
import {
  comparisonPromptsSchema,
  regressionSetSchema,
  syntheticClinicalNote,
} from "./tier2-regression-set";
import {
  chartToolRequest,
  chartToolText,
  regressionFailureLimit,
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
  ![2, 4].includes(prompts[1].version) ||
  prompts[1].model !== "claude-sonnet-5-5"
)
  throw new Error("Exact v1 and inactive Sonnet5.5 candidate models required");
for (const p of prompts)
  if (createHash("md5").update(p.body).digest("hex") !== p.body_md5 || p.body !== prompts[0].body)
    throw new Error("Prompt snapshot drift");
const source = readFileSync(new URL("../docs/tier2_regression_set.json", import.meta.url));
const set = regressionSetSchema.parse(JSON.parse(source.toString()));
const order = mixedCaseOrder(set.cases);
const identity = {
  fixture_sha256: createHash("sha256").update(source).digest("hex"),
  prompt_sha256: createHash("sha256").update(JSON.stringify(prompts)).digest("hex"),
  contract_sha256: createHash("sha256")
    .update(readFileSync(new URL("../src/lib/ai-output.ts", import.meta.url)))
    .digest("hex"),
  seed: comparisonSeed,
  order,
};
const outputPath = process.env.COMPARISON_OUTPUT ?? "/tmp/tier2-comparison.json";
const providerResponse = z.object({
  content: z.array(z.unknown()),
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
        identity?: typeof identity;
        attempts?: Attempt[];
        chunks?: unknown[];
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
          overcoded_reason?: string | null;
        }[];
      })
    : { cases: [] };
if ("identity" in existing && JSON.stringify(existing.identity) !== JSON.stringify(identity))
  throw new Error("Resume identity mismatch; keep prior partial evidence separate");
const result = {
  identity,
  fixture_sha256: createHash("sha256").update(source).digest("hex"),
  promotion: false,
  cases: existing.cases,
  attempts: "attempts" in existing ? (existing.attempts ?? []) : ([] as Attempt[]),
  chunks: "chunks" in existing ? (existing.chunks ?? []) : ([] as unknown[]),
  results: [] as unknown[],
};
const checkpoint = () => {
  writeFileSync(`${outputPath}.tmp`, JSON.stringify(result, null, 2));
  renameSync(`${outputPath}.tmp`, outputPath);
};
const versions = (process.env.COMPARISON_VERSIONS ?? `1,${prompts[1].version}`)
  .split(",")
  .map(Number);
const budgetMs = Number(process.env.CHUNK_BUDGET_MS ?? 570000);
if (!Number.isFinite(budgetMs) || budgetMs < 250001 || budgetMs > 570000)
  throw new Error(
    "Chunk budget must reserve bounded original and repair calls, and stay below 570 seconds",
  );
// shortcut: offline sandbox lock, use a database lease before scheduling across hosts.
const releaseLock = acquireComparisonLock("/tmp/revlens-direct-regression.lock");
process.once("exit", releaseLock);
const chunk = new Date().toISOString();
const chunkStarted = performance.now();
let chunkCompleted = 0;
try {
  for (const prompt of prompts) {
    if (!versions.includes(prompt.version)) continue;
    if (
      result.cases.some(
        (c) =>
          c.version === prompt.version &&
          ["HTTP_401", "HTTP_402", "HTTP_403", "HTTP_429"].includes(c.failure ?? ""),
      )
    )
      throw new Error(
        "Prior provider denial or rate limit: restore access and explicitly authorize recovery before more calls",
      );
    if (
      result.attempts.some(
        (a) => a.version === prompt.version && ["started", "unknown"].includes(a.status),
      )
    )
      throw new Error(
        "Prior interrupted outcome requires provider reconciliation before continuing",
      );
    if (
      regressionFailureLimit(
        result.cases.filter((c) => c.version === prompt.version && c.failure !== null).length,
        set.cases.length,
      )
    )
      throw new Error("Prior regression failure threshold exceeded");
    if (
      prompt.version !== 1 &&
      (result.cases.filter((c) => c.version === 1).length !== 204 ||
        result.cases.some((c) => c.version === 1 && c.failure !== null))
    )
      throw new Error("Finish v1 before the candidate");
    for (let position = start; position < end; position++) {
      const index = order[position];
      if (result.cases.some((c) => c.version === prompt.version && c.index === index)) continue;
      if (unresolvedAttempt(result.attempts, prompt.version, index))
        throw new Error(
          "Interrupted call outcome unknown; reconcile provider usage before a user-authorized repeat",
        );
      if (!chunkCanStart(chunkCompleted, performance.now() - chunkStarted, budgetMs)) break;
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
          const attempt: Attempt = {
            chunk,
            version: prompt.version,
            index,
            repair,
            status: "started",
            input_tokens: 0,
            output_tokens: 0,
            usage_complete: false,
          };
          result.attempts.push(attempt);
          checkpoint();
          try {
            const response = await fetch("https://api.anthropic.com/v1/messages", {
              method: "POST",
              signal: AbortSignal.timeout(120000),
              headers: {
                "x-api-key": key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
              },
              body: JSON.stringify(
                chartToolRequest(
                  prompt.model,
                  prompt.body,
                  `Encounter facts: {"specialty":"Dermatology","synthetic":true}\nBilled lines: ${JSON.stringify(c.billed)}\nApplicable NCCI edits for these codes: []\nencounter_id: ${encounterId}\nChart note:\n<<<\n${syntheticClinicalNote(c.note_text)}\n>>>${repair ? "\nThe previous response failed validation. Use the tool with the exact encounter_id and complete schema." : ""}`,
                ),
              ),
            });
            if (!response.ok) {
              attempt.status =
                response.status >= 400 && response.status < 500 ? "rejected" : "unknown";
              checkpoint();
              throw new Error(`HTTP_${response.status}`);
            }
            const data = providerResponse.parse(await response.json());
            attempt.status = "received";
            if (data.usage) {
              input += data.usage.input_tokens;
              output += data.usage.output_tokens;
              attempt.input_tokens = data.usage.input_tokens;
              attempt.output_tokens = data.usage.output_tokens;
              attempt.usage_complete = true;
            } else complete = false;
            checkpoint();
            return chartToolText(data.content);
          } catch (error) {
            if (attempt.status === "started") attempt.status = "unknown";
            if (!attempt.usage_complete && attempt.status !== "rejected") complete = false;
            checkpoint();
            throw error;
          }
        }, encounterId);
      } catch (error) {
        failure = aiFailureCode(error);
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
        overcoded_reason: review?.em_review?.rationale ?? null,
      });
      checkpoint();
      chunkCompleted++;
      console.log(JSON.stringify({ version: prompt.version, completed_index: index + 1, failure }));
      if ((position + 1) % comparisonBatchSize === 0 || position + 1 === end)
        console.log(
          JSON.stringify({
            version: prompt.version,
            batch_saved: Math.ceil((position + 1) / comparisonBatchSize),
          }),
        );
      if (["HTTP_401", "HTTP_402", "HTTP_403", "HTTP_429"].includes(failure ?? "")) break;
      if (
        regressionFailureLimit(
          result.cases.filter((row) => row.version === prompt.version && row.failure !== null)
            .length,
          set.cases.length,
        )
      )
        break;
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
          (() => {
            const valid = rows
              .filter((c) => c.failure === null)
              .map((c) => ({ expected: c.expected[type], predicted: c.predicted[type] }));
            const metrics = detection(valid);
            return { ...metrics, tn: valid.filter((c) => !c.expected && !c.predicted).length };
          })(),
        ]),
      ),
      input_tokens: input,
      output_tokens: output,
      estimated_token_usd:
        rows.length > 0 && price && rows.every((c) => c.usage_complete)
          ? (input * price.input + output * price.output) / 1e6
          : null,
      pricing_source: price?.source ?? null,
      p95_ms: p95(rows.map((c) => c.duration_ms)),
      overcoded_false_positives: rows
        .filter((c) => !c.failure && !c.expected.overcoded_em && c.predicted.overcoded_em)
        .slice(0, 10)
        .map((c) => ({ index: c.index, reason: c.overcoded_reason ?? null })),
    };
  });
  checkpoint();
  console.log(JSON.stringify({ results: result.results }, null, 2));
} finally {
  result.chunks.push({
    id: chunk,
    completed_cases: chunkCompleted,
    duration_ms: performance.now() - chunkStarted,
    versions: prompts
      .filter((p) => versions.includes(p.version))
      .map((p) => ({
        version: p.version,
        model: p.model,
        ...attemptCost(
          result.attempts.filter((a) => a.chunk === chunk && a.version === p.version),
          prices[p.model],
        ),
      })),
  });
  checkpoint();
}
