import { beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

(globalThis as unknown as { Deno: unknown }).Deno = {
  env: {
    get: (k: string) =>
      ({ CHART_REVIEW_TEST: "1", ANTHROPIC_API_KEY: "test" })[k as "ANTHROPIC_API_KEY"],
  },
  serve: () => {},
};
let reviewTick: typeof import("../src/backend/fns/chart-review.server").reviewTick;
beforeAll(async () => {
  ({ reviewTick } = await import("../src/backend/fns/chart-review.server"));
});

// Synthetic visits with notes; flag row for chart_review_ai as given.
function fakeDb(pending: number, flag: { enabled: boolean } | null) {
  const rpcs: string[] = [];
  const reviews: Record<string, unknown>[] = [];
  const db = {
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      Object.assign(chain, {
        select: () => chain,
        eq: () => chain,
        like: () => chain,
        order: () => chain,
        update: () => chain,
        limit: async () => ({ data: [] }),
        contains: async () => ({ count: 0, error: null }),
        maybeSingle: async () => ({ data: table === "feature_flags" ? flag : null }),
        single: async () =>
          table === "ai_reviews"
            ? { data: { id: "rev" } }
            : { data: { id: "v", org_id: "o", note_status: "received", deidentified_enc: null } },
        insert: (row: Record<string, unknown>) => {
          if (table === "ai_reviews") reviews.push(row);
          return { select: () => ({ single: async () => ({ data: { id: "rev" } }) }) };
        },
      });
      return chain;
    },
    rpc: async (fn: string) => {
      rpcs.push(fn);
      if (fn === "claim_next_chart_visit") return { data: pending-- > 0 ? `v${pending}` : null };
      return { data: null };
    },
  };
  return { db: db as unknown as SupabaseClient, rpcs, reviews };
}

describe("chart_review_ai off switch", () => {
  it("OFF: no AI check or Claude call; every visit goes to the coder queue as AI unavailable", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const preflight = vi.fn(async () => ({ ok: true, code: "OK" }));
    const { db, rpcs, reviews } = fakeDb(2, { enabled: false });
    expect((await reviewTick(db, 10_000, preflight)).reviewed).toBe(1);
    expect(preflight).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(reviews).toHaveLength(1);
    expect(
      reviews.every(
        (r) => r.valid === false && (r.result as { error: string }).error === "AI_DISABLED",
      ),
    ).toBe(true);
    expect(rpcs.filter((x) => x === "create_chart_findings")).toHaveLength(1);
    fetchSpy.mockRestore();
  });
  it("ON (no flag row): runs the AI check as today", async () => {
    const preflight = vi.fn(async () => ({ ok: false, code: "HTTP_401" }));
    const { db, reviews } = fakeDb(2, null);
    expect(await reviewTick(db, 10_000, preflight)).toEqual({ reviewed: 0, paused: "HTTP_401" });
    expect(preflight).toHaveBeenCalledOnce();
    expect(reviews).toHaveLength(0);
  });
});
