import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

(
  globalThis as typeof globalThis & {
    Deno: { env: { get: (k: string) => string | undefined }; serve: () => void };
  }
).Deno = {
  env: { get: (k: string) => (({ CHART_REVIEW_TEST: "1" }) as Record<string, string>)[k] },
  serve: () => {},
};
let backoffMinutes: (n: number) => number, consecutiveFails: (r: { action: string }[]) => number;
let reviewTick: (
  db: SupabaseClient,
  budget?: number,
  pf?: () => Promise<{ ok: boolean; code: string }>,
) => Promise<{ reviewed: number; paused?: string }>;
beforeAll(async () => {
  ({ reviewTick, backoffMinutes, consecutiveFails } =
    await import("../src/backend/fns/chart-review.server"));
});

// Fake database: `pending` visits waiting; records every rpc call.
function fakeDb(pending: number) {
  const rpcs: string[] = [];
  const chain = {
    like: () => chain,
    order: () => chain,
    limit: async () => ({ data: [] }),
    insert: async () => ({}),
    update: () => chain,
    select: () => chain,
    eq: () => chain,
    is: () => chain,
    single: async () => ({ data: { id: "v", org_id: "o", note_status: "unavailable" } }),
    maybeSingle: async () => ({ data: null }),
    then: (r: (value: { count: number }) => unknown) => r({ count: pending }),
  };
  const db = {
    from: () => chain,
    rpc: async (fn: string) => {
      rpcs.push(fn);
      if (fn === "claim_next_chart_visit") return { data: pending-- > 0 ? `v${pending}` : null };
      return { data: null };
    },
  };
  return { db: db as unknown as SupabaseClient, rpcs };
}

describe("Tier 2 background review queue", () => {
  it("reviews exactly one visit per worker tick even with time left", async () => {
    const { db, rpcs } = fakeDb(3);
    const r = await reviewTick(db, 10_000, async () => ({ ok: true, code: "OK" }));
    expect(r.reviewed).toBe(1);
    expect(rpcs.filter((x) => x === "claim_next_chart_visit")).toHaveLength(1);
    expect(rpcs.at(-1)).toBe("finish_chart_review_runs");
  });
  it("touches no visit while the AI preflight fails", async () => {
    const { db, rpcs } = fakeDb(5);
    expect(await reviewTick(db, 10_000, async () => ({ ok: false, code: "HTTP_401" }))).toEqual({
      reviewed: 0,
      paused: "HTTP_401",
    });
    expect(rpcs.filter((x) => x === "claim_next_chart_visit")).toHaveLength(1); // claim released, nothing reviewed
  });
  it("database claims one visit at a time across practices, server-only", () => {
    const sql = readFileSync("supabase-source/migrations/0130_tier2_review_queue.sql", "utf8");
    expect(sql).toContain("e.ai_claimed_at > now() - interval '10 minutes') THEN RETURN NULL");
    expect(sql).toContain("FROM public, anon, authenticated");
  });
  it("Start review returns at once and the minute worker runs the queue", () => {
    expect(readFileSync("src/backend/fns/chart-review.server.ts", "utf8")).toContain(
      'return json({ status: "queued" }, 202);',
    );
    expect(readFileSync("src/routes/api/public/cron/$job.ts", "utf8")).toContain(
      '{ fn: "chart-review", body: { action: "tick" } }',
    );
  });

  it("backs off 1, 5, 15, then 60 minutes while the AI check keeps failing", () => {
    expect([1, 2, 3, 4, 9].map(backoffMinutes)).toEqual([1, 5, 15, 60, 60]);
    const f = { action: "tier2_tick_preflight_failed:HTTP_401" },
      ok = { action: "tier2_tick_preflight_ok" };
    expect(consecutiveFails([f, f, ok, f])).toBe(2);
    expect(consecutiveFails([ok, f])).toBe(0);
  });
  it("makes no AI call when no review is waiting", async () => {
    const { db } = fakeDb(0);
    let calls = 0;
    expect(
      await reviewTick(db, 10_000, async () => {
        calls++;
        return { ok: true, code: "OK" };
      }),
    ).toEqual({ reviewed: 0 });
    expect(calls).toBe(0);
  });
  it("skips the AI call during back-off and alerts admins only on the first failure", async () => {
    const { db } = fakeDb(2);
    let calls = 0;
    const chain = db.from("synthetic") as unknown as {
      like: () => unknown;
      order: () => unknown;
      limit: () => Promise<{ data: { action: string; at: string }[] }>;
    };
    chain.like = () => chain;
    chain.order = () => chain;
    chain.limit = async () => ({
      data: [{ action: "tier2_tick_preflight_failed:HTTP_401", at: new Date().toISOString() }],
    });
    expect(
      await reviewTick(db, 10_000, async () => {
        calls++;
        return { ok: false, code: "HTTP_401" };
      }),
    ).toEqual({ reviewed: 0, paused: "BACKOFF" });
    expect(calls).toBe(0);
    const src = readFileSync("src/backend/fns/chart-review.server.ts", "utf8");
    expect(src).toMatch(/if\s*\(fails === 0\)\s*await sendAlert\(\s*db,\s*"tier2_review_paused"/);
  });
});
