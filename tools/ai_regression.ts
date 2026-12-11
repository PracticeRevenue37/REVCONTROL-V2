// STAGING ONLY. bun tools/ai_regression.ts
// Chart-review AI regression (PRD 16.3): runs the staging chart_review prompt over the fixed FICTIONAL
// encounters in tests/fixtures/ai_regression_set.json and fails if agreement drops below the PRD targets
// (E/M 90%, procedure codes 95%). Nothing is written to the database.
//
// Env: STAGING_SUPABASE_URL, STAGING_SERVICE_ROLE_KEY (read prompt_versions only), ANTHROPIC_API_KEY,
//      PROMPT_VERSION_ID and tests/fixtures/chart-review-candidate.json for prompt changes.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { passes, score, type Review } from "./ai_regression_score";

type SyntheticEncounter = { id: string; note: string; billed_lines: { cpt: string }[] };

const env = (k: string) => process.env[k] ?? "";
const PROD = ["mcqibmwriatitztyacyd", "nqybanhbkwngworihnfb", "rcm-audit.lovable.app"];
const url = env("STAGING_SUPABASE_URL");
if (!url || !env("STAGING_SERVICE_ROLE_KEY") || !env("ANTHROPIC_API_KEY")) {
  console.error("AI REGRESSION SKIPPED: staging secrets are not set.");
  process.exit(env("REQUIRE_AI_REGRESSION") === "1" ? 1 : 0);
}
if (
  PROD.some((p) => url.includes(p)) ||
  (env("PROD_SUPABASE_URL") && url === env("PROD_SUPABASE_URL"))
) {
  console.error("BLOCKED: refusing to use the production backend.");
  process.exit(1);
}

const set = JSON.parse(
  readFileSync(join(import.meta.dir, "..", "tests", "fixtures", "ai_regression_set.json"), "utf8"),
);
const db = createClient(url, env("STAGING_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const q = db.from("prompt_versions").select("id,body,model,version").eq("task", "chart_review");
const { data: prompt, error } = await (
  env("PROMPT_VERSION_ID") ? q.eq("id", env("PROMPT_VERSION_ID")) : q.eq("is_active", true)
).maybeSingle();
if (error || !prompt) {
  console.error("AI REGRESSION FAILED: no chart_review prompt found on staging.");
  process.exit(1);
}
const { data: staging, error: stagingError } = await db
  .from("engine_settings")
  .select("value")
  .eq("key", "env.is_staging")
  .maybeSingle();
if (stagingError || staging?.value !== true) {
  console.error("BLOCKED: AI target is not verified staging");
  process.exit(1);
}
// A changed prompt must be explicitly staged as a candidate, never silently test the old active prompt.
if (env("REQUIRE_CANDIDATE_PROMPT") === "1" && !env("PROMPT_VERSION_ID")) {
  console.error("BLOCKED: candidate PROMPT_VERSION_ID required for changed chart prompt");
  process.exit(1);
}
const model = prompt.model;
const promptBody = prompt.body;
if (env("REQUIRE_CANDIDATE_PROMPT") === "1") {
  let candidate: { body?: string; model?: string };
  try {
    candidate = JSON.parse(
      readFileSync(
        join(import.meta.dir, "..", "tests/fixtures/chart-review-candidate.json"),
        "utf8",
      ),
    );
  } catch {
    console.error("BLOCKED: PR candidate manifest missing or invalid");
    process.exit(1);
  }
  if (candidate.body !== promptBody || candidate.model !== model) {
    console.error("BLOCKED: staging prompt does not match this PR's candidate body/model");
    process.exit(1);
  }
}

function userMessage(e: SyntheticEncounter) {
  return [
    `Encounter facts: ${JSON.stringify({ specialty: "Dermatology", synthetic: true })}`,
    `Billed lines: ${JSON.stringify(e.billed_lines)}`,
    "Applicable NCCI edits for these codes: []",
    `encounter_id: ${e.id}`,
    "Chart note:",
    "<<<",
    e.note,
    ">>>",
  ].join("\n");
}

async function review(e: SyntheticEncounter): Promise<Review | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": env("ANTHROPIC_API_KEY"),
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 3000,
        temperature: 0,
        system: promptBody,
        messages: [{ role: "user", content: userMessage(e) }],
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (r.status === 429 || r.status >= 500) {
      await new Promise((s) => setTimeout(s, 5000 * (attempt + 1)));
      continue;
    }
    if (!r.ok) return null;
    const text = ((await r.json()).content ?? [])
      .filter((c: { type: string; text: string }) => c.type === "text")
      .map((c: { type: string; text: string }) => c.text)
      .join("");
    const m = text.match(/\{[\s\S]*\}/);
    try {
      return m ? JSON.parse(m[0]) : null;
    } catch {
      return null;
    }
  }
  return null;
}

const cases = [];
for (const e of set.encounters) {
  const billedEm =
    e.billed_lines.map((l: { cpt: string }) => l.cpt).find((c: string) => /^992\d\d$/.test(c)) ??
    null;
  cases.push({ expected: e.expected, billedEm, review: await review(e) });
}
const s = score(cases);
const ok = passes(s, set.targets);
const line = `${ok ? "PASSED" : "FAILED"}: E/M ${s.em_pct}% (${s.em}, target ${set.targets.em_pct}%), procedures ${s.procedure_pct}% (${s.procedures}, target ${set.targets.procedure_pct}%), prompt v${prompt.version ?? "?"}`;
console.log(`AI REGRESSION ${line}`);
if (env("GITHUB_STEP_SUMMARY"))
  writeFileSync(env("GITHUB_STEP_SUMMARY"), `AI regression ${line}\n`, { flag: "a" });
process.exit(ok ? 0 : 1);
