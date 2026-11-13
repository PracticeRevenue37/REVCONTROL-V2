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
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertTestApp } from "./test-target";
import { submitTwenty, validateLoadAccounts } from "./load-test-rules";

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
type Account = { email: string; password: string; org_id: string; synthetic_generator: string };
const accounts = JSON.parse(
  readFileSync(flag("--accounts") ?? "staging-accounts.json", "utf8"),
) as Account[];
validateLoadAccounts(accounts);
const backend = createClient(URL, isolated.key, { auth: { persistSession: false, autoRefreshToken: false } });
const staging = await backend.from("engine_settings").select("value").eq("key", "env.is_staging").single();
const uploads = await backend.from("engine_settings").select("value").eq("key", "uploads.accept_real").single();
if (staging.error || staging.data?.value !== true || uploads.error || uploads.data?.value !== false)
  throw new Error("BLOCKED: staging marker and real-uploads OFF must be verified");
// Complete authentication/readiness for all accounts before the simultaneous start barrier.
const prepared = [];
for (const account of accounts) {
  const db = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: true } });
  const auth = await db.auth.signInWithPassword({ email: account.email, password: account.password });
  if (auth.error || !auth.data.session) throw new Error("BLOCKED: owner sign-in failed");
  const org = await backend.from("organizations").select("id,is_test").eq("id", account.org_id).single();
  const context = await db.rpc("my_context");
  const validSession = await db.rpc("security_session_valid");
  const readiness = await db.rpc("onboarding_status");
  const ready = readiness.data as Record<string, boolean> | null;
  if (org.error || org.data?.is_test !== true || context.error || context.data?.org_id !== account.org_id
      || context.data?.role !== "practice_owner" || validSession.error || validSession.data !== true || readiness.error
      || !ready?.profile || !ready?.providers || !ready?.baa || !ready?.upload)
    throw new Error("BLOCKED: prepared synthetic test owner readiness required");
  prepared.push({ db, account, token: auth.data.session.access_token });
}

const TIMEOUT_MS = 45 * 60_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function start(actor: typeof prepared[number], i: number) {
  const t0 = Date.now();
  const r = await fetch(`${APP}/api/public/fn/start-audit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${actor.token}`,
    },
    body: "{}",
  });
  if (!r.ok) throw new Error("Audit start failed");
  const { run_id } = (await r.json()) as { run_id: string };
  if (!/^[a-f\d-]{36}$/i.test(run_id)) throw new Error("Invalid started audit identifier");
  return { actor, i, t0, run_id, submission_ms: Date.now() - t0 };
}

async function wait(started: Awaited<ReturnType<typeof start>>) {
  const { actor, i, t0, run_id, submission_ms } = started;
  while (Date.now() - t0 < TIMEOUT_MS) {
    const { data, error } = await actor.db.from("audit_runs").select("status").eq("id", run_id).single();
    if (error) return { i, ok: false, ms: Date.now() - t0, submission_ms, status: "read failed" };
    if (["complete", "failed", "cancelled"].includes(data?.status ?? "")) {
      const report = await actor.db.rpc("report_for_viewer", { p_run: run_id });
      const published = !report.error && !!report.data?.published_at;
      return { i, ok: data?.status === "complete" && published, ms: Date.now() - t0, submission_ms,
        status: data?.status ?? "unknown", published };
    }
    await sleep(15_000);
  }
  return { i, ok: false, ms: Date.now() - t0, submission_ms, status: "timed out" };
}

console.log(`Submitting ${RUNS} synthetic audits together through the existing queue ...`);
let results;
const barrier = Date.now();
try {
  const started = await submitTwenty(prepared, start);
  results = await Promise.all(started.map(wait));
} catch {
  console.error("FAIL: load submission or polling failed; no private response retained. Inspect staging jobs before retrying.");
  process.exit(1);
}
const done = results.filter((r) => r.ok);
const slowest = Math.max(0, ...done.map((r) => r.ms));
for (const r of results)
  console.log(
    `run ${String(r.i + 1).padStart(2)}: ${r.status}${r.ms ? ` in ${(r.ms / 60000).toFixed(1)} min` : ""}`,
  );
console.log(
  `\nFinished: ${done.length}/${RUNS}. Slowest: ${(slowest / 60000).toFixed(1)} min (PRD target: report ready in under 30 min).`,
);
writeFileSync(flag("--output") ?? "staging-load-results.json", JSON.stringify({
  mode: "staging-queued-audits", elapsed_ms: Date.now() - barrier, results,
}, null, 2), { mode: 0o600 });
process.exit(done.length === RUNS ? 0 : 1);
