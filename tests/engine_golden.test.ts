// STAGING ONLY. bun test ./tests/engine_golden.test.ts
// Engine golden-dataset test (PRD 16.3): loads the synthetic sample-data into a test practice,
// runs a Tier 1 audit, and compares the results with docs/golden_expected.json.
//
// It is skipped unless RUN_STAGING_TESTS=1 and these variables point at a STAGING copy of the app:
//   STAGING_APP_URL            e.g. https://staging-xyz.lovable.app (the app that serves /api/public/fn/*)
//   STAGING_SUPABASE_URL       staging backend URL
//   STAGING_PUBLISHABLE_KEY    staging publishable (anon) key - never a service key
//   STAGING_OWNER_EMAIL / STAGING_OWNER_PASSWORD
//                              a TEST practice owner whose setup steps and BAA are already done
// Never point this at production: it uploads files and starts a real audit run.
import { beforeAll, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertTestApp } from "../tools/test-target";

const env = (k: string) => process.env[k] ?? "";
const ENABLED =
  env("RUN_STAGING_TESTS") === "1" && !!env("STAGING_APP_URL") && !!env("STAGING_SUPABASE_URL");
const t = ENABLED ? test : test.skip;
const UPLOADS: [string, string][] = [
  ["charge_detail.csv", "charge_detail"],
  ["payment_detail.csv", "payment_detail"],
  ["ar_aging.csv", "ar_aging"],
  ["fee_schedule_bluecross.csv", "fee_schedule"],
  ["denial_report.csv", "denial_report"],
  ["cpt_frequency.csv", "cpt_frequency"],
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let db: SupabaseClient,
  token = "",
  orgId = "",
  dir = "",
  golden: any,
  payload: any;

async function fn<T>(name: string, body: unknown): Promise<T> {
  const r = await fetch(`${env("STAGING_APP_URL")}/api/public/fn/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${name} failed: ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

beforeAll(async () => {
  if (!ENABLED) return;
  const isolated = assertTestApp();
  if (env("STAGING_SUPABASE_URL") !== isolated.url || env("STAGING_APP_URL") !== isolated.app)
    throw new Error("Test/staging target mismatch.");
  if (/rcm-audit\.lovable\.app/.test(env("STAGING_APP_URL")))
    throw new Error("Refusing to run against the production app.");
  dir = mkdtempSync(join(tmpdir(), "rcm-golden-"));
  execFileSync(
    "python3",
    [join(import.meta.dir, "..", "tools", "generate_synthetic_data.py"), dir],
    { stdio: "ignore" },
  );
  golden = JSON.parse(
    readFileSync(join(import.meta.dir, "..", "docs", "golden_expected.json"), "utf8"),
  );
  db = createClient(env("STAGING_SUPABASE_URL"), env("STAGING_PUBLISHABLE_KEY"), {
    auth: { persistSession: false },
  });
  const s = await db.auth.signInWithPassword({
    email: env("STAGING_OWNER_EMAIL"),
    password: env("STAGING_OWNER_PASSWORD"),
  });
  if (s.error) throw s.error;
  if (!s.data.session) throw new Error("Test session missing.");
  token = s.data.session.access_token;
  orgId = (await db.rpc("my_org_id")).data as string;

  for (const [file, type] of UPLOADS) {
    const path = `${orgId}/${crypto.randomUUID()}-${file}`;
    const bytes = readFileSync(join(dir, file));
    const up = await db.storage.from("uploads").upload(path, bytes, { contentType: "text/csv" });
    if (up.error) throw up.error;
    const reg = await db.rpc("register_file", {
      p_storage_path: path,
      p_original_name: file,
      p_report_type: type,
      p_size_bytes: bytes.length,
    });
    if (reg.error) throw reg.error;
    await fn("parse-file", { file_id: reg.data });
  }
  const { run_id } = await fn<{ run_id: string }>("start-audit", {});
  for (let i = 0; i < 180; i++) {
    const r = await db
      .from("reports")
      .select("payload")
      .eq("run_id", run_id)
      .not("published_at", "is", null)
      .limit(1);
    if (r.data?.length) {
      payload = r.data[0].payload;
      break;
    }
    const run = await db.from("audit_runs").select("status").eq("id", run_id).single();
    if (run.data?.status === "failed") throw new Error("Audit run failed");
    await sleep(10_000);
  }
  if (!payload)
    throw new Error(
      "Report not published within 30 minutes (it may be held for staff review on staging).",
    );
}, 40 * 60_000);

t("totals: claim lines match", async () => {
  const { count } = await db
    .from("claim_lines")
    .select("id", { count: "exact", head: true })
    .eq("org_id", orgId);
  expect(count).toBe(golden.totals.claim_lines);
});

t("denial rate by payer matches exactly", () => {
  for (const payer of ["Medicare", "Blue Cross"]) {
    const row = payload.denials.by_payer.find((p: any) => p.payer === payer);
    expect(row.denial_rate_lines_pct).toBe(golden.denials[payer].denial_rate_lines_pct);
    expect(row.denied_lines).toBe(golden.denials[payer].denied_lines);
  }
});

t("modifier 25 rate by provider matches exactly", () => {
  for (const [name, rate] of Object.entries(golden.modifier25_rate)) {
    const row = payload.coding.mod25.find((m: any) => m.provider === name);
    expect(row.mod25_rate_pct).toBe(rate);
  }
});

t("A/R and underpayments match exactly", () => {
  const k = (key: string) => payload.kpis.find((x: any) => x.key === key)?.value;
  expect(k("days_in_ar")).toBe(golden.ar.days_in_ar);
  expect(k("ar_over_90")).toBe(golden.ar.ar_over_90_pct);
  expect(payload.underpayments.lines).toBe(golden.underpayment.underpaid_lines);
  expect(payload.underpayments.period_usd).toBeCloseTo(golden.underpayment.variance_usd, 2);
});

t(
  "headline: date-independent buckets add up; recoverable denials stay inside the denied total",
  () => {
    // Appeal deadlines depend on today's date, so recoverable denials shrink over time.
    const b = payload.headline.buckets as Record<string, number>;
    const sum = Object.values(b).reduce((s, v) => s + Number(v), 0);
    expect(Math.abs(payload.headline.usd - sum)).toBeLessThan(1);
    const deniedTotal =
      golden.denials.Medicare.denied_usd + golden.denials["Blue Cross"].denied_usd;
    const rec = Number(b["recoverable_denials_usd"] ?? 0);
    expect(rec).toBeGreaterThanOrEqual(0);
    expect(rec).toBeLessThanOrEqual(deniedTotal);
    expect(payload.headline.usd - rec).toBeGreaterThan(0);
  },
);
