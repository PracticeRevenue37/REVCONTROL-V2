// Offline synthetic PDFs only; no database writes or activation.
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { extractText } from "unpdf";
import { z } from "zod";
import {
  chartToolRequest,
  chartToolText,
  chartOutputWithRepair,
  aiFailureCode,
  narrativeOutputSchema,
  AI_DATA_POLICY,
} from "../src/lib/ai-output";
import { syntheticClinicalNote } from "./tier2-regression-set";
import {
  twentyMetrics,
  resumeMatches,
  type TwentyExpected,
  type TwentyReview,
} from "./tier2-twenty-metrics";
import { p95 } from "./chart-comparison-metrics";

const hash = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");
const key = process.env.ANTHROPIC_API_KEY;
if (!key || !process.env.PROMPT_SNAPSHOTS || !process.env.TWENTY_NOTES_ZIP)
  throw new Error("Secure key, prompt snapshots and synthetic ZIP required");
const prompts = z
  .array(
    z.object({
      id: z.string(),
      task: z.string(),
      version: z.number(),
      model: z.string(),
      is_active: z.boolean(),
      body: z.string(),
    }),
  )
  .parse(JSON.parse(readFileSync(process.env.PROMPT_SNAPSHOTS, "utf8")));
const chartPrompts = prompts.filter((p) => p.task === "chart_review");
if (
  chartPrompts.length !== 2 ||
  !chartPrompts.some((p) => p.version === 1 && p.model === "claude-sonnet-4-5") ||
  !chartPrompts.some((p) => p.version === 2 && p.model === "claude-sonnet-5-5" && !p.is_active) ||
  chartPrompts[0]?.body !== chartPrompts[1]?.body
)
  throw new Error("Exact chart snapshots required");
const source = readFileSync("docs/tier2_expected.json");
const fixture = JSON.parse(source.toString()) as {
  synthetic_data_only: boolean;
  required_note_banner: string;
  encounters: (TwentyExpected & {
    pdf_filename: string;
    pdf_sha256: string;
    synthetic_account: string;
    claim_number: string;
    provider: string;
  })[];
};
if (!fixture.synthetic_data_only || fixture.encounters.length !== 20)
  throw new Error("Synthetic twenty-case fixture required");
const zip = unzipSync(new Uint8Array(readFileSync(process.env.TWENTY_NOTES_ZIP)));
const notes: string[] = [];
for (const e of fixture.encounters) {
  const files = Object.keys(zip).filter((f) => f.split("/").at(-1) === e.pdf_filename);
  const bytes = files.length === 1 ? zip[files[0]] : undefined;
  if (!bytes || hash(bytes) !== e.pdf_sha256) throw new Error("SYNTHETIC_PDF_HASH_MISMATCH");
  const { text } = await extractText(bytes.slice(), { mergePages: true });
  const raw = String(text);
  if (!raw.includes("SYNTHETIC TEST DATA")) throw new Error("SYNTHETIC_BANNER_MISSING");
  // Preserve signature presence without sending the fictional signer's identity.
  const signed = raw.includes("Electronically signed:");
  const note = syntheticClinicalNote(raw)
    .replaceAll(e.synthetic_account, "[ACCOUNT]")
    .replaceAll(e.claim_number, "[CLAIM]")
    .replaceAll(e.provider, "[PROVIDER]");
  notes.push(
    note +
      (signed ? "\nElectronically signed by clinician. Synthetic signature for testing only." : ""),
  );
}
const identity = {
  fixture: hash(source),
  prompts: hash(JSON.stringify(prompts)),
  contract: hash(readFileSync("src/lib/ai-output.ts")),
  notes: notes.map(hash),
};
type Row = {
  version: number;
  index: number;
  review: TwentyReview | null;
  failure: string | null;
  repaired: boolean;
  duration_ms: number;
  input_tokens: number;
  output_tokens: number;
};
const path = process.env.COMPARISON_OUTPUT ?? "docs/TIER2_TWENTY_RESULTS_2026-11-10.json";
const saved = existsSync(path)
  ? (JSON.parse(readFileSync(path, "utf8")) as { identity: typeof identity; cases: Row[] })
  : null;
if (saved && !resumeMatches(saved.identity, identity)) throw new Error("RESUME_IDENTITY_MISMATCH");
const result = {
  identity,
  promotion: false,
  cases: saved?.cases ?? [],
  results: [] as unknown[],
  summary: null as unknown,
};
const save = () => {
  writeFileSync(`${path}.tmp`, JSON.stringify(result, null, 2));
  renameSync(`${path}.tmp`, path);
};
const responseSchema = z.object({
  content: z.array(z.unknown()),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }),
});
const request = async (body: unknown) => {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) throw new Error(`HTTP_${response.status}`);
  return responseSchema.parse(await response.json());
};
for (const prompt of chartPrompts.sort((a, b) => a.version - b.version)) {
  for (let index = 0; index < 20; index++) {
    if (result.cases.some((r) => r.version === prompt.version && r.index === index)) continue;
    const e = fixture.encounters[index];
    const id = `synthetic-twenty-${index + 1}`;
    const started = performance.now();
    let input = 0,
      output = 0,
      repaired = false,
      review: TwentyReview | null = null,
      failure: string | null = null;
    try {
      review = await chartOutputWithRepair(async (repair) => {
        repaired ||= repair;
        const data = await request(
          chartToolRequest(
            prompt.model,
            prompt.body,
            `Encounter facts: {"specialty":"Dermatology","synthetic":true}\nBilled lines: ${JSON.stringify(e.billed_lines)}\nApplicable NCCI edits: []\nencounter_id: ${id}\nChart note:\n<<<\n${notes[index]}\n>>>${repair ? "\nUse the tool with the exact encounter_id and complete schema." : ""}`,
          ),
        );
        input += data.usage.input_tokens;
        output += data.usage.output_tokens;
        return chartToolText(data.content);
      }, id);
    } catch (error) {
      failure = aiFailureCode(error);
    }
    result.cases.push({
      version: prompt.version,
      index,
      review,
      failure,
      repaired,
      duration_ms: performance.now() - started,
      input_tokens: input,
      output_tokens: output,
    });
    save();
    console.log(JSON.stringify({ version: prompt.version, completed: index + 1, failure }));
    if (failure) throw new Error(failure);
  }
}
result.results = chartPrompts.map((p) => {
  const rows = result.cases.filter((r) => r.version === p.version);
  return {
    version: p.version,
    model: p.model,
    completed: rows.length,
    ...twentyMetrics(
      rows.map((r) => ({ expected: fixture.encounters[r.index], review: r.review })),
    ),
    invalid_outputs: rows.filter((r) => r.failure).length,
    repairs: rows.filter((r) => r.repaired).length,
    input_tokens: rows.reduce((n, r) => n + r.input_tokens, 0),
    output_tokens: rows.reduce((n, r) => n + r.output_tokens, 0),
    cost_usd: null,
    p95_ms: p95(rows.map((r) => r.duration_ms)),
  };
});
save();
const summaryPrompt = prompts.find((p) => p.task === "narrative" && p.version === 2);
if (summaryPrompt) {
  const summary = {
    practice: "Synthetic TEST practice",
    headline_usd: 1000,
    buckets: { underpayment: 600, aged_ar: 400 },
    kpis: {
      days_in_ar: 45,
      net_collection_rate_pct: 80,
      ar_over_90_pct: 20,
      denial_rates: [{ payer: "Synthetic payer", pct: 10 }],
    },
    compliance: { high: 1, medium: 2 },
  };
  const started = performance.now();
  try {
    const data = await request({
      model: summaryPrompt.model,
      max_tokens: 900,
      system: `${summaryPrompt.body}\n${AI_DATA_POLICY}\nThe headline is exactly $1,000.`,
      messages: [{ role: "user", content: `Audit summary data:\n${JSON.stringify(summary)}` }],
    });
    const content = z
      .array(z.object({ type: z.string(), text: z.string().optional() }))
      .parse(data.content);
    const narrative = narrativeOutputSchema.parse(
      JSON.parse(
        content
          .filter((c) => c.type === "text")
          .map((c) => c.text ?? "")
          .join(""),
      ),
    );
    const numbers = [...JSON.stringify(narrative).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) =>
      Number(m[0].replaceAll(",", "")),
    );
    const allowed = new Set([1000, 600, 400, 45, 80, 20, 10, 1, 2, 3]);
    result.summary = {
      version: 2,
      prompt_id: summaryPrompt.id,
      checked_cases: 1,
      failed_cases:
        numbers.every((n) => allowed.has(n)) && narrative.paragraphs[0]?.includes("$1,000") ? 0 : 1,
      usage: data.usage,
      duration_ms: performance.now() - started,
      recorded: false,
      recording_blocker: "SUMMARY_TEST_TABLE_MISSING",
      output: narrative,
    };
  } catch (error) {
    result.summary = {
      version: 2,
      checked_cases: 1,
      failed_cases: 1,
      failure: aiFailureCode(error),
      recorded: false,
    };
  }
} else result.summary = { failure: "SUMMARY_V2_SNAPSHOT_MISSING", recorded: false };
save();
console.log(JSON.stringify({ results: result.results, summary: result.summary }));
