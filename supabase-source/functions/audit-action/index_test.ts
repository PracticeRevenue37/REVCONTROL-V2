// SYNTHETIC DATA ONLY.  deno test --allow-env --allow-read --allow-net supabase-source/functions
// Integration tests (staging only): AA_IT=1 SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY
//   AA_OWNER_TOKEN AA_MEMBER_TOKEN AA_OTHER_ORG_TOKEN AA_RUN_ID (queued synthetic tier-1 run of owner's org)
import "../_shared/test-env.ts";
import { assert, assertEquals } from "jsr:@std/assert@1";
import { decide, handler } from "./index.ts";
import { codeForSqlState, SAFE_CODES, SAFE_CODE_RE, safeLog } from "../_shared/safe-error.ts";
import { handler as runAuditHandler } from "../run-audit/index.ts";

const none = { isAdmin: false, isOwner: false, isCoder: false };
const owner = { ...none, isOwner: true },
  admin = { ...none, isAdmin: true },
  coder = { ...none, isCoder: true };
const queued = { tier: 1, status: "queued" };
const PHI =
  /(doe|jane|\d{3}-\d{2}-\d{4}|\$\d|ACCT|select |insert |violates|duplicate key|at line|stack)/i;

Deno.test("practice member cannot restart", () =>
  assertEquals(decide("restart", none, queued), "FORBIDDEN"),
);
Deno.test("owner/admin can restart a queued or failed run", () => {
  assertEquals(decide("restart", owner, queued), null);
  assertEquals(decide("restart", admin, { tier: 1, status: "failed" }), null);
});
Deno.test("restart of a running run is blocked (no duplicate active jobs)", () => {
  assertEquals(decide("restart", owner, { tier: 1, status: "running" }), "ALREADY_RUNNING");
  assertEquals(decide("restart", owner, { tier: 1, status: "scoring" }), "ALREADY_RUNNING");
});
Deno.test("only admins republish, and a note is required", () => {
  assertEquals(decide("republish", owner, queued, "x"), "ADMIN_ONLY");
  assertEquals(decide("republish", coder, queued, "x"), "ADMIN_ONLY");
  assertEquals(decide("republish", admin, queued, "  "), "NOTE_REQUIRED");
  assertEquals(decide("republish", admin, queued, "Corrected payer"), null);
});
Deno.test("rerun_engine is admin only", () =>
  assertEquals(decide("rerun_engine", owner, queued), "ADMIN_ONLY"),
);
Deno.test("tier2_publish only in tier2 scoring state", () => {
  assertEquals(decide("tier2_publish", owner, { tier: 2, status: "complete" }), "INVALID_STATE");
  assertEquals(decide("tier2_publish", none, { tier: 2, status: "scoring" }), "FORBIDDEN");
});

Deno.test("SQLSTATE mapping never needs message text; all codes match format", () => {
  assertEquals(codeForSqlState("57014"), "TIMEOUT");
  assertEquals(codeForSqlState("23505"), "VALIDATION_FAILED");
  assertEquals(codeForSqlState(undefined), "DATABASE_OPERATION_FAILED");
  for (const [k, v] of Object.entries(SAFE_CODES)) {
    assert(SAFE_CODE_RE.test(k));
    assert(!PHI.test(v));
  }
});

Deno.test("safeLog drops free text and keeps only ids/codes", () => {
  const lines: string[] = [];
  const orig = console.error;
  console.error = (s: string) => lines.push(s);
  try {
    safeLog("ENGINE_FAILED", "engine", {
      run_id: "11111111-1111-1111-1111-111111111111",
      note: "Doe, Jane DOB 01/02/1960 $412.00",
    });
  } finally {
    console.error = orig;
  }
  assertEquals(lines.length, 1);
  assert(!PHI.test(lines[0]));
  assert(lines[0].includes("ENGINE_FAILED"));
});

Deno.test("run-audit rejects any non-service-role caller", async () => {
  Deno.env.set("SUPABASE_URL", Deno.env.get("SUPABASE_URL") ?? "http://127.0.0.1:1");
  Deno.env.set(
    "SUPABASE_SERVICE_ROLE_KEY",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "test-service",
  );
  const r = await runAuditHandler(
    new Request("http://x", {
      method: "POST",
      headers: { Authorization: "Bearer user-jwt" },
      body: '{"run_id":"11111111-1111-1111-1111-111111111111"}',
    }),
  );
  assertEquals(r.status, 403);
  assertEquals((await r.json()).code, "FORBIDDEN");
});

Deno.test("audit-action rejects unauthenticated and bad input without echoing it", async () => {
  Deno.env.set("SUPABASE_ANON_KEY", Deno.env.get("SUPABASE_ANON_KEY") ?? "anon");
  const r1 = await handler(new Request("http://x", { method: "POST", body: "{}" }));
  assertEquals(r1.status, 401);
  const r2 = await handler(
    new Request("http://x", {
      method: "POST",
      headers: { Authorization: "Bearer t" },
      body: '{"action":"restart","run_id":"Doe, Jane"}',
    }),
  );
  const b = await r2.text();
  assertEquals(r2.status, 400);
  assert(!PHI.test(b));
});

const it = Deno.env.get("AA_IT") === "1";
const call = (tok: string, body: unknown) =>
  handler(
    new Request("http://x", {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}` },
      body: JSON.stringify(body),
    }),
  );
Deno.test({
  name: "IT: member cannot restart; other org cannot restart/republish",
  ignore: !it,
  fn: async () => {
    const run_id = Deno.env.get("AA_RUN_ID")!;
    assertEquals(
      (await (await call(Deno.env.get("AA_MEMBER_TOKEN")!, { action: "restart", run_id })).json())
        .code,
      "FORBIDDEN",
    );
    assertEquals(
      (
        await (
          await call(Deno.env.get("AA_OTHER_ORG_TOKEN")!, { action: "restart", run_id })
        ).json()
      ).code,
      "NOT_FOUND",
    );
    assertEquals(
      (
        await (
          await call(Deno.env.get("AA_OTHER_ORG_TOKEN")!, {
            action: "republish",
            run_id,
            change_note: "x",
          })
        ).json()
      ).code,
      "NOT_FOUND",
    );
    assertEquals(
      (
        await (
          await call(Deno.env.get("AA_OWNER_TOKEN")!, {
            action: "republish",
            run_id,
            change_note: "x",
          })
        ).json()
      ).code,
      "ADMIN_ONLY",
    );
  },
});
Deno.test({
  name: "IT: two concurrent restarts -> exactly one succeeds",
  ignore: !it,
  fn: async () => {
    const run_id = Deno.env.get("AA_RUN_ID")!,
      tok = Deno.env.get("AA_OWNER_TOKEN")!;
    const rs = await Promise.all([
      call(tok, { action: "restart", run_id }),
      call(tok, { action: "restart", run_id }),
    ]);
    const codes = await Promise.all(rs.map((r) => r.json()));
    assertEquals(codes.filter((c) => c.ok).length, 1);
    assertEquals(codes.filter((c) => c.code === "ALREADY_RUNNING").length, 1);
  },
});
