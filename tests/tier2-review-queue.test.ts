import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

(globalThis as any).Deno = { env: { get: (k: string) => ({ CHART_REVIEW_TEST: "1" } as Record<string, string>)[k] }, serve: () => {} };
let reviewTick: (db: SupabaseClient, budget?: number, pf?: () => Promise<{ ok: boolean; code: string }>) => Promise<{ reviewed: number; paused?: string }>;
beforeAll(async () => { ({ reviewTick } = await import("../src/backend/fns/chart-review.server")); });

// Fake database: `pending` visits waiting; records every rpc call.
function fakeDb(pending: number) {
  const rpcs: string[] = [];
  const chain: any = { update: () => chain, select: () => chain, eq: () => chain, is: () => chain, single: async () => ({ data: { id: "v", org_id: "o", note_status: "unavailable" } }),
    maybeSingle: async () => ({ data: null }), then: (r: any) => r({ count: pending }) };
  const db = { from: () => chain, rpc: async (fn: string) => { rpcs.push(fn); if (fn === "claim_next_chart_visit") return { data: pending-- > 0 ? `v${pending}` : null }; return { data: null }; } };
  return { db: db as unknown as SupabaseClient, rpcs };
}

describe("Tier 2 background review queue", () => {
  it("reviews visits one at a time until none are left", async () => {
    const { db, rpcs } = fakeDb(3);
    const r = await reviewTick(db, 10_000, async () => ({ ok: true, code: "OK" }));
    expect(r.reviewed).toBe(3);
    expect(rpcs.filter((x) => x === "claim_next_chart_visit")).toHaveLength(4);
    expect(rpcs.at(-1)).toBe("finish_chart_review_runs");
  });
  it("touches no visit while the AI preflight fails", async () => {
    const { db, rpcs } = fakeDb(5);
    expect(await reviewTick(db, 10_000, async () => ({ ok: false, code: "HTTP_401" }))).toEqual({ reviewed: 0, paused: "HTTP_401" });
    expect(rpcs.filter((x) => x === "claim_next_chart_visit")).toHaveLength(1);   // claim released, nothing reviewed
  });
  it("database claims one visit at a time across practices, server-only", () => {
    const sql = readFileSync("supabase-source/migrations/0131_tier2_review_queue.sql", "utf8");
    expect(sql).toContain("e.ai_claimed_at > now() - interval '10 minutes') THEN RETURN NULL");
    expect(sql).toContain("FROM public, anon, authenticated");
  });
  it("Start review returns at once and the minute worker runs the queue", () => {
    expect(readFileSync("src/backend/fns/chart-review.server.ts", "utf8")).toContain('return json({ status: "queued" }, 202);');
    expect(readFileSync("src/routes/api/public/cron/$job.ts", "utf8")).toContain('{ fn: "chart-review", body: { action: "tick" } }');
  });
});
