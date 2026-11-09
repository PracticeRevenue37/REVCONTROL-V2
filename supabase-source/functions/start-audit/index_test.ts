// Tests for start-audit. SYNTHETIC DATA ONLY.
// Unit tests run anywhere:            deno test supabase-source/functions/start-audit
// Integration tests need a LOCAL / staging Supabase seeded with the synthetic
// fixtures below (never production). Set:
//   SA_IT=1 SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY
//   SA_OWNER_TOKEN (owner, BAA + parsed 835 + 837P), SA_MEMBER_TOKEN,
//   SA_OWNER_NOBAA_TOKEN, SA_OWNER_NOFILES_TOKEN, SA_OTHER_ORG_TOKEN
import "../_shared/test-env.ts";
import { assert, assertEquals } from "jsr:@std/assert@1";
import { handler, mapDbError, MESSAGES } from "./index.ts";

const PHI = /\b(\d{3}-\d{2}-\d{4}|DOB|patient|member id|ACCT\d+)\b/i;
const call = (token?: string) =>
  handler(
    new Request("http://x/start-audit", {
      method: "POST",
      body: "{}",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );

Deno.test("error mapping never echoes raw database text", () => {
  const m = mapDbError('ERROR: insert failed for patient "Doe, Jane" DOB 01/02/1960');
  assertEquals(m.code, "start_failed");
  assert(!PHI.test(m.error));
  assertEquals(mapDbError("Please sign the BAA first").code, "baa_missing");
  assertEquals(mapDbError("An audit is already running.").code, "already_running");
  assertEquals(
    mapDbError('duplicate key value violates unique constraint "audit_runs_one_active_tier1"').code,
    "already_running",
  );
  assertEquals(mapDbError("Only the practice owner can run the audit").code, "not_owner");
});

Deno.test("all user messages are PHI-free", () => {
  for (const v of Object.values(MESSAGES)) assert(!PHI.test(v));
});

Deno.test("unauthenticated request is rejected", async () => {
  Deno.env.set("SUPABASE_URL", Deno.env.get("SUPABASE_URL") ?? "http://127.0.0.1:1");
  Deno.env.set("SUPABASE_ANON_KEY", Deno.env.get("SUPABASE_ANON_KEY") ?? "anon");
  const r = await call();
  assertEquals(r.status, 401);
  assertEquals((await r.json()).code, "not_signed_in");
});

const it = Deno.env.get("SA_IT") === "1";
const t = (name: string, env: string) => Deno.env.get(env)!;

Deno.test({
  name: "IT: practice member cannot start",
  ignore: !it,
  fn: async () => {
    const r = await call(t("m", "SA_MEMBER_TOKEN"));
    assertEquals(r.status, 403);
    assertEquals((await r.json()).code, "not_owner");
  },
});
Deno.test({
  name: "IT: owner without BAA is rejected",
  ignore: !it,
  fn: async () => {
    const r = await call(t("o", "SA_OWNER_NOBAA_TOKEN"));
    assertEquals((await r.json()).code, "baa_missing");
  },
});
Deno.test({
  name: "IT: owner without parsed files is rejected",
  ignore: !it,
  fn: async () => {
    const b = await (await call(t("o", "SA_OWNER_NOFILES_TOKEN"))).json();
    assert(["missing_835", "missing_claims_file"].includes(b.code));
  },
});
Deno.test({
  name: "IT: valid org creates one run + 12 jobs; second call is blocked",
  ignore: !it,
  fn: async () => {
    const { createClient } = await import("npm:@supabase/supabase-js@2");
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const r1 = await call(t("o", "SA_OWNER_TOKEN"));
    const b1 = await r1.json();
    assertEquals(r1.status, 200);
    assert(b1.run_id);
    assertEquals(b1.status, "queued");
    assert(!PHI.test(JSON.stringify(b1)));
    const { count } = await admin
      .from("engine_jobs")
      .select("id", { count: "exact", head: true })
      .eq("run_id", b1.run_id)
      .eq("status", "queued");
    assertEquals(count, 12);
    const r2 = await call(t("o", "SA_OWNER_TOKEN"));
    const b2 = await r2.json();
    assertEquals(r2.status, 409);
    assertEquals(b2.code, "already_running");
    // cross-org isolation: another org's user sees nothing
    const other = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${t("x", "SA_OTHER_ORG_TOKEN")}` } },
    });
    const { data } = await other.from("audit_runs").select("id").eq("id", b1.run_id);
    assertEquals(data?.length ?? 0, 0);
    const { data: jobs } = await other.from("engine_jobs").select("id").eq("run_id", b1.run_id);
    assertEquals(jobs?.length ?? 0, 0);
  },
});
