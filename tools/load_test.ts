#!/usr/bin/env bun
// =====================================================================
//  WARNING: STAGING ONLY. NEVER RUN THIS AGAINST PRODUCTION.
//  It starts 20 real Tier 1 audit runs at the same time (PRD 16.3 load test).
//  Each run uses AI credits and backend time. Use only test practices with synthetic data.
// =====================================================================
//
// Usage:
//   bun tools/load_test.ts --staging --accounts staging-accounts.json [--runs 20]
//
// staging-accounts.json is a list of TEST practice owners whose setup, BAA and uploads are already done
// (one audit per practice can run at a time, so use 20 different test practices):
//   [{ "email": "load01@example.test", "password": "..." }, ...]
// Environment: STAGING_APP_URL, STAGING_SUPABASE_URL, STAGING_PUBLISHABLE_KEY (never a service key).
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertTestApp } from "./test-target";

const args = process.argv.slice(2);
const flag = (n: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!args.includes("--staging")) {
  console.error(
    "Refusing to run: this load test is for STAGING only. Re-run with --staging against a staging copy.",
  );
  process.exit(1);
}
const APP = process.env["STAGING_APP_URL"] ?? "",
  URL = process.env["STAGING_SUPABASE_URL"] ?? "",
  KEY = process.env["STAGING_PUBLISHABLE_KEY"] ?? "";
const isolated = assertTestApp();
if (APP !== isolated.app || URL !== isolated.url) throw new Error("Test/staging target mismatch.");
if (!APP || !URL || !KEY) {
  console.error("Set STAGING_APP_URL, STAGING_SUPABASE_URL and STAGING_PUBLISHABLE_KEY.");
  process.exit(1);
}
if (/rcm-audit\.lovable\.app/.test(APP)) {
  console.error("Refusing to run: STAGING_APP_URL is the production app.");
  process.exit(1);
}
const RUNS = Number(flag("--runs") ?? 20);
if (RUNS !== 20) throw new Error("This suite requires exactly 20 concurrent runs.");
const accounts = JSON.parse(
  readFileSync(flag("--accounts") ?? "staging-accounts.json", "utf8"),
) as { email: string; password: string }[];
if (accounts.length < RUNS) {
  console.error(`Need ${RUNS} test accounts, found ${accounts.length}.`);
  process.exit(1);
}

const TIMEOUT_MS = 45 * 60_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function one(acct: { email: string; password: string }, i: number) {
  const db = createClient(URL, KEY, { auth: { persistSession: false } });
  const s = await db.auth.signInWithPassword(acct);
  if (s.error || !s.data.session) return { i, ok: false, ms: 0, status: `sign-in failed` };
  const t0 = Date.now();
  const r = await fetch(`${APP}/api/public/fn/start-audit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${s.data.session.access_token}`,
    },
    body: "{}",
  });
  if (!r.ok) return { i, ok: false, ms: 0, status: `start failed (${r.status})` };
  const { run_id } = (await r.json()) as { run_id: string };
  while (Date.now() - t0 < TIMEOUT_MS) {
    const { data } = await db.from("audit_runs").select("status").eq("id", run_id).single();
    if (data?.status === "complete" || data?.status === "failed")
      return { i, ok: data.status === "complete", ms: Date.now() - t0, status: data.status };
    await sleep(15_000);
  }
  return { i, ok: false, ms: Date.now() - t0, status: "timed out" };
}

console.log(`Starting ${RUNS} audit runs at once on ${APP} ...`);
const results = await Promise.all(accounts.slice(0, RUNS).map(one));
const done = results.filter((r) => r.ok);
const slowest = Math.max(0, ...done.map((r) => r.ms));
for (const r of results)
  console.log(
    `run ${String(r.i + 1).padStart(2)}: ${r.status}${r.ms ? ` in ${(r.ms / 60000).toFixed(1)} min` : ""}`,
  );
console.log(
  `\nFinished: ${done.length}/${RUNS}. Slowest: ${(slowest / 60000).toFixed(1)} min (PRD target: report ready in under 30 min).`,
);
process.exit(done.length === RUNS ? 0 : 1);
