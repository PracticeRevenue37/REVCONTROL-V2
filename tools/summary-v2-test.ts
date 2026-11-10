// One synthetic numeric-only summary call; never writes certification or activates a prompt.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { AI_DATA_POLICY, aiFailureCode, narrativeOutputSchema } from "../src/lib/ai-output";
import { summaryNumbersValid } from "./tier2-twenty-metrics";
import { acquireComparisonLock } from "./tier2-chunks";

const key = process.env.ANTHROPIC_API_KEY;
const snapshot = process.env.SUMMARY_SNAPSHOT;
if (!key || !snapshot) throw new Error("Secure direct key and exact summary snapshot required");
const prompt = z
  .object({
    id: z.string().uuid(),
    task: z.literal("narrative"),
    version: z.literal(2),
    model: z.literal("claude-sonnet-5-5"),
    body: z.string(),
  })
  .parse(JSON.parse(readFileSync(snapshot, "utf8")));
const path = process.env.SUMMARY_OUTPUT ?? "docs/SUMMARY_V2_TEST_2026-11-10.json";
const release = acquireComparisonLock("/tmp/revlens-direct-regression.lock");
process.once("exit", release);
const started = Date.now();
const result = {
  prompt_id: prompt.id,
  version: prompt.version,
  model: prompt.model,
  prompt_fingerprint: createHash("sha256").update(`${prompt.body}\n${prompt.model}`).digest("hex"),
  started_at: new Date(started).toISOString(),
  checked_cases: 1,
  failed_cases: 1,
  working_key: false,
  recorded: false,
  recording_blocker: "SUMMARY_TEST_TABLE_MISSING",
  status: "started",
  duration_ms: 0,
  input_tokens: 0,
  output_tokens: 0,
  estimated_token_usd: null as number | null,
  pricing_source: "https://platform.claude.com/docs/en/about-claude/pricing",
  failure: null as string | null,
  numbers_valid: false,
};
writeFileSync(path, JSON.stringify(result, null, 2));
try {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model: prompt.model,
      max_tokens: 900,
      system: `${prompt.body}\n${AI_DATA_POLICY}\nThe headline is exactly $1,000.`,
      messages: [
        {
          role: "user",
          content: `Audit summary data:\n${JSON.stringify({ practice: "Synthetic TEST practice", headline_usd: 1000, buckets: { underpayment: 600, aged_ar: 400 }, kpis: { days_in_ar: 45, net_collection_rate_pct: 80, ar_over_90_pct: 20, denial_rates: [{ payer: "Synthetic payer", pct: 10 }] }, compliance: { high: 1, medium: 2 } })}`,
        },
      ],
    }),
  });
  if (!response.ok) {
    result.status = response.status < 500 ? "rejected" : "unknown";
    throw new Error(`HTTP_${response.status}`);
  }
  const data = z
    .object({
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
      usage: z.object({
        input_tokens: z.number().nonnegative(),
        output_tokens: z.number().nonnegative(),
      }),
    })
    .parse(await response.json());
  result.input_tokens = data.usage.input_tokens;
  result.output_tokens = data.usage.output_tokens;
  result.estimated_token_usd = (result.input_tokens * 3 + result.output_tokens * 15) / 1e6;
  result.working_key = true;
  result.status = "received";
  writeFileSync(path, JSON.stringify(result, null, 2));
  const narrative = narrativeOutputSchema.parse(
    JSON.parse(
      data.content
        .filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join(""),
    ),
  );
  result.numbers_valid = summaryNumbersValid(narrative);
  result.failed_cases = result.numbers_valid ? 0 : 1;
} catch (error) {
  result.failure = aiFailureCode(error);
  if (result.status === "started") result.status = "unknown";
} finally {
  result.duration_ms = Date.now() - started;
  writeFileSync(path, JSON.stringify(result, null, 2));
}
console.log(JSON.stringify(result));
