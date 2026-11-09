#!/usr/bin/env bun
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { assertTestApp } from "./test-target";

const target = assertTestApp();
const path = process.env.TEST_SECURITY_FIXTURES;
const key = process.env.TEST_PUBLISHABLE_KEY;
if (!path || !key) throw new Error("BLOCKED: Test fixtures and publishable key required.");
type Actor = { email: string; password: string; org_id: string };
type Fixtures = {
  synthetic_generator: string;
  owner_a: Actor;
  owner_b: Actor;
  no_baa: Actor;
  internal: Actor[];
  report_b: string;
  upload_b: string;
  upload_b_path: string;
  thread_b: string;
};
const fixtures = JSON.parse(readFileSync(path, "utf8")) as Fixtures;
if (fixtures.synthetic_generator !== "tools/generate_synthetic_data.py")
  throw new Error("BLOCKED: Generator-only fixtures required.");
let failures = 0;
async function check(label: string, fn: () => Promise<boolean>) {
  let ok = false;
  try {
    ok = await fn();
  } catch {
    /* Never print provider errors or PHI. */
  }
  console.log(`${ok ? "PASS" : "FAIL"}: ${label}`);
  if (!ok) failures++;
}
async function actor(a: Actor) {
  const db = createClient(target.url, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const result = await db.auth.signInWithPassword({ email: a.email, password: a.password });
  if (result.error || !result.data.session) throw new Error("Test actor sign-in failed");
  return { db, token: result.data.session.access_token };
}
const a = await actor(fixtures.owner_a),
  b = await actor(fixtures.owner_b);
for (const [table, id] of [
  ["reports", fixtures.report_b],
  ["files", fixtures.upload_b],
  ["support_tickets", fixtures.thread_b],
]) {
  await check(`IDOR ${table}: B positive control then A denied`, async () => {
    const own = await b.db.from(table).select("id").eq("id", id);
    const other = await a.db.from(table).select("id").eq("id", id);
    return !own.error && own.data?.length === 1 && (!!other.error || other.data?.length === 0);
  });
}
async function post(token: string, service: string, body: unknown) {
  return fetch(`${target.app}/api/public/fn/${service}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
await check("IDOR signed URL with swapped B file ID", async () =>
  [401, 403, 404].includes(
    (await post(a.token, "get-download-url", { file_id: fixtures.upload_b })).status,
  ),
);
await check("Own download requires step-up", async () =>
  [401, 403].includes(
    (await post(b.token, "get-download-url", { file_id: fixtures.upload_b })).status,
  ),
);
await check("IDOR support thread message insertion", async () => {
  const result = await a.db
    .from("support_messages")
    .insert({ ticket_id: fixtures.thread_b, body: "Synthetic isolation probe", is_staff: false });
  return !!result.error;
});
const noBaa = await actor(fixtures.no_baa);
const dir = mkdtempSync(join(tmpdir(), "baa-probe-"));
execFileSync("python3", ["tools/generate_synthetic_data.py", dir], { stdio: "ignore" });
const bytes = readFileSync(join(dir, "charge_detail.csv"));
await check("BAA storage denies generated CSV", async () => {
  const result = await noBaa.db.storage
    .from("uploads")
    .upload(`${fixtures.no_baa.org_id}/security-probe.csv`, bytes, { contentType: "text/csv" });
  return !!result.error;
});
await check("BAA server register_file denies generated CSV", async () => {
  const result = await noBaa.db.rpc("register_file", {
    p_storage_path: `${fixtures.no_baa.org_id}/security-probe.csv`,
    p_original_name: "security-probe.csv",
    p_report_type: "charge_detail",
    p_size_bytes: bytes.length,
  });
  return !!result.error;
});
for (const internal of fixtures.internal)
  await check("Internal AAL1 denied at admin aggregate endpoint", async () => {
    const user = await actor(internal);
    const response = await fetch(`${target.app}/api/public/admin-control`, {
      method: "POST",
      headers: { Authorization: `Bearer ${user.token}`, "Content-Type": "application/json" },
      body: "{}",
    });
    return [401, 403].includes(response.status);
  });
await check("Anonymous report read denied", async () => {
  const anon = createClient(target.url, key, { auth: { persistSession: false } });
  const result = await anon.from("reports").select("id").eq("id", fixtures.report_b);
  return !!result.error || result.data?.length === 0;
});
// Fresh sessions are disposed; no tokens are serialized or retained.
await Promise.all([a.db.auth.signOut(), b.db.auth.signOut(), noBaa.db.auth.signOut()]);
process.exitCode = failures ? 1 : 0;
