// CI ONLY: golden engine test against the DISPOSABLE local database started by `supabase start`.
// bun tools/ci_golden_engine.ts
// Loads tools/generate_synthetic_data.py output through the real parse-file code, starts an audit with the
// real start_audit SQL, runs every engine with the unchanged run_engine SQL, builds the report payload
// and compares it with golden_expected.json. Exits 1 with "GOLDEN ENGINE FAILED: <what changed>".
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const env = (k: string) => process.env[k] ?? "";
const url = env("SUPABASE_URL");
if (env("CI_LOCAL_SUPABASE") !== "1" || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) {
  console.error("BLOCKED: this test only runs against the local CI database (CI_LOCAL_SUPABASE=1, http://127.0.0.1)."); process.exit(1);
}
const anon = env("SUPABASE_ANON_KEY"), service = env("SUPABASE_SERVICE_ROLE_KEY");
const admin = createClient(url, service, { auth: { persistSession: false } });
const failures: string[] = [];
const check = (ok: boolean, what: string) => { if (!ok) failures.push(what); };
const must = <T>(r: { data: T; error: any }, step: string): T => { if (r.error) throw new Error(`${step}: ${r.error.message}`); return r.data; };

const dir = mkdtempSync(join(tmpdir(), "ci-golden-"));
execFileSync("python3", [join(import.meta.dir, "generate_synthetic_data.py"), dir], { stdio: "ignore" });
const golden = JSON.parse(readFileSync(join(import.meta.dir, "..", "docs", "golden_expected.json"), "utf8"));

// Synthetic owner (signup trigger creates the practice), uploads open, BAA signed.
const email = `golden-${Date.now()}@ci-test.invalid`, password = `Ci!${crypto.randomUUID()}`;
must(await admin.auth.admin.createUser({ email, password, email_confirm: true,
  user_metadata: { full_name: "CI Golden Owner", practice_name: "Sunny Dermatology (CI TEST)", specialty: "Dermatology" } }), "create user");
must(await admin.from("engine_settings").upsert({ key: "uploads.accept_real", value: true }, { onConflict: "key" }), "open uploads");
const user = createClient(url, anon, { auth: { persistSession: false } });
const session = must(await user.auth.signInWithPassword({ email, password }), "sign in").session!;
const orgId = must(await user.rpc("my_org_id"), "my_org_id") as string;
must(await user.rpc("sign_baa", { p_signer_name: "CI Golden Owner", p_signer_title: "Owner", p_baa_version: "ci" }), "sign BAA");

process.env.SUPABASE_ANON_KEY = anon;
const { getHandler } = await import("../src/backend/fns/parse-file.server");
const parse = getHandler()!;
for (const [file, type] of [["charge_detail.csv", "charge_detail"], ["payment_detail.csv", "payment_detail"], ["ar_aging.csv", "ar_aging"],
  ["fee_schedule_bluecross.csv", "fee_schedule"], ["denial_report.csv", "denial_report"], ["cpt_frequency.csv", "cpt_frequency"]]) {
  const path = `${orgId}/${crypto.randomUUID()}-${file}`, bytes = readFileSync(join(dir, file));
  must(await user.storage.from("uploads").upload(path, bytes, { contentType: "text/csv" }), `upload ${file}`);
  const id = must(await user.rpc("register_file", { p_storage_path: path, p_original_name: file, p_report_type: type, p_size_bytes: bytes.length }), `register ${file}`);
  const res = await parse(new Request("http://ci/parse-file", { method: "POST", headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ file_id: id }) }));
  if (!res.ok) throw new Error(`parse ${file}: HTTP ${res.status}`);
}
// Payer types are confirmed by the practice in the app; the generator's names map cleanly.
const runId = must(await user.rpc("start_audit"), "start_audit") as string;
const jobs = must(await admin.from("engine_jobs").select("engine").eq("run_id", runId), "engine jobs") as { engine: string }[];
for (const j of jobs) must(await admin.rpc("run_engine", { p_run: runId, p_engine: j.engine }), `engine ${j.engine}`);
const payload = must(await admin.rpc("build_report_payload", { p_run: runId }), "build_report_payload") as any;

const { count } = await admin.from("claim_lines").select("id", { count: "exact", head: true }).eq("org_id", orgId);
check(count === golden.totals.claim_lines, `claim lines ${count} (expected ${golden.totals.claim_lines})`);
for (const payer of ["Medicare", "Blue Cross"]) {
  const row = payload?.denials?.by_payer?.find((p: any) => p.payer === payer);
  check(row?.denial_rate_lines_pct === golden.denials[payer].denial_rate_lines_pct, `${payer} denial rate ${row?.denial_rate_lines_pct} (expected ${golden.denials[payer].denial_rate_lines_pct})`);
  check(row?.denied_lines === golden.denials[payer].denied_lines, `${payer} denied lines ${row?.denied_lines} (expected ${golden.denials[payer].denied_lines})`);
}
for (const [name, rate] of Object.entries(golden.modifier25_rate)) {
  const row = payload?.coding?.mod25?.find((m: any) => m.provider === name);
  check(row?.mod25_rate_pct === rate, `modifier 25 rate for ${name} ${row?.mod25_rate_pct} (expected ${rate})`);
}
const k = (key: string) => payload?.kpis?.find((x: any) => x.key === key)?.value;
check(k("days_in_ar") === golden.ar.days_in_ar, `days in A/R ${k("days_in_ar")} (expected ${golden.ar.days_in_ar})`);
check(k("ar_over_90") === golden.ar.ar_over_90_pct, `A/R over 90 ${k("ar_over_90")} (expected ${golden.ar.ar_over_90_pct})`);
check(payload?.underpayments?.lines === golden.underpayment.underpaid_lines, `underpaid lines ${payload?.underpayments?.lines} (expected ${golden.underpayment.underpaid_lines})`);
check(Math.abs(Number(payload?.underpayments?.period_usd) - golden.underpayment.variance_usd) < 0.01, `underpayment $${payload?.underpayments?.period_usd} (expected $${golden.underpayment.variance_usd})`);
const b = (payload?.headline?.buckets ?? {}) as Record<string, number>;
const sum = Object.values(b).reduce((s, v) => s + Number(v), 0);
check(Math.abs(Number(payload?.headline?.usd) - sum) < 1, `headline $${payload?.headline?.usd} does not equal its buckets ($${sum})`);

if (failures.length) { console.error(`GOLDEN ENGINE FAILED: ${failures.join("; ")}`); process.exit(1); }
console.log(`GOLDEN ENGINE PASSED: ${jobs.length} engines, ${count} claim lines, totals match golden_expected.json`);
