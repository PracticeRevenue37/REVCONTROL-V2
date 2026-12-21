import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("../src/backend/fns/_shared/phi-keys.server", () => ({
  decryptWithKey: async () => "Synthetic note",
}));
vi.mock("../src/backend/fns/_shared/disclosure.server", () => ({
  guardDisclosure: async () => {},
}));
vi.mock("../src/backend/fns/_shared/ops-events.server", () => ({ recordOp: async () => {} }));
vi.mock("../src/backend/fns/_shared/runtime.server", () => ({
  makeDeno: () => ({
    Deno: { env: { get: (k: string) => (k === "ANTHROPIC_BASE_URL" ? undefined : "synthetic") }, serve: () => {} },
    getHandler: () => undefined,
  }),
  localFetch: vi.fn(),
  phiKeyBytes: vi.fn(),
}));
import {
  chartCallBudget,
  reviewEncounter,
  reviewTick,
} from "../src/backend/fns/chart-review.server";
import { localFetch } from "../src/backend/fns/_shared/runtime.server";

function fakeDb(prior = 0, failure = "") {
  const reviews: Record<string, unknown>[] = [];
  const updates: Record<string, unknown>[] = [];
  const rpc = vi.fn(async (fn: string) => ({
    data:
      fn === "claim_next_chart_visit"
        ? "visit"
        : fn === "review_context"
          ? { facts: {}, billed_lines: [], encounter_id: "visit" }
          : null,
    error: null,
  }));
  const db = {
    rpc,
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        like: () => q,
        order: () => q,
        limit: async () => ({ data: [] }),
        maybeSingle: async () => ({ data: { enabled: false } }),
        then: (resolve: (r: { error: null; count: number }) => unknown) =>
          resolve({ error: null, count: 0 }),
        contains: async () => ({
          count:
            prior +
            reviews.filter((r) => (r.result as { error?: string })?.error === "TIMEOUT").length,
          error: failure === "history" ? {} : null,
        }),
        update: (row: Record<string, unknown>) => {
          updates.push(row);
          return q;
        },
        insert: (row: Record<string, unknown>) => {
          if (failure !== "save") reviews.push(row);
          return q;
        },
        single: async () => ({
          data:
            table === "sample_encounters"
              ? { id: "visit", org_id: "org", note_status: "uploaded" }
              : table === "chart_notes"
                ? { deidentified_enc: "synthetic" }
                : { id: "review" },
          error: table === "ai_reviews" && failure === "save" ? {} : null,
        }),
      };
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, reviews, updates, rpc };
}
const prompt = { id: "prompt", body: "synthetic", model: "unchanged-synthetic-model" };
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("chart visit timeout budget and durable retries", () => {
  it("a marked worker tick claims only one visit", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const { db, rpc } = fakeDb();
      await reviewTick(db);
      expect(rpc.mock.calls.filter(([fn]) => fn === "claim_next_chart_visit")).toHaveLength(1);
      expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({ worker: "chart-review", visit_limit: 1, ai_timeout_ms: 30_000 });
    } finally {
      log.mockRestore();
    }
  });
  it("three persisted timeouts never cause a fourth AI attempt", async () => {
    const { db, rpc, reviews } = fakeDb(3);
    await reviewEncounter(db, "visit", prompt);
    expect(localFetch).not.toHaveBeenCalled();
    expect(reviews).toHaveLength(0);
    expect(rpc.mock.calls.filter(([fn]) => fn === "create_chart_findings")).toHaveLength(1);
  });
  it("caps AI at 30 seconds with five seconds reserved for saving", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    expect(chartCallBudget(40_000)).toBe(30_000);
    expect(chartCallBudget(25_000)).toBe(20_000);
    expect(chartCallBudget(4_000)).toBe(1);
  });
  it.each([0, 1, 2])(
    "timeout with %i prior attempts makes one call and only attempt three finalizes",
    async (prior) => {
      vi.mocked(localFetch).mockRejectedValue(new DOMException("synthetic", "TimeoutError"));
      const { db, reviews, rpc, updates } = fakeDb(prior);
      await reviewEncounter(db, "visit", prompt, Date.now() + 40_000);
      expect(localFetch).toHaveBeenCalledTimes(1);
      expect(reviews).toEqual([
        // the mocked note has no provider signature line; the fixed rule is saved even when the AI call fails
        expect.objectContaining({
          valid: false,
          result: { error: "TIMEOUT", _checks: { signature_missing: true } },
        }),
      ]);
      const finalized = rpc.mock.calls.filter(([fn]) => fn === "create_chart_findings");
      expect(finalized).toHaveLength(prior === 2 ? 1 : 0);
      expect(updates).toHaveLength(prior === 2 ? 0 : 1);
      if (prior < 2) expect(updates[0]).toEqual({ ai_claimed_at: null });
    },
  );
  it.each(["history", "save"])("%s failure never creates unavailable findings", async (failure) => {
    vi.mocked(localFetch).mockRejectedValue(new DOMException("synthetic", "TimeoutError"));
    const { db, rpc } = fakeDb(0, failure);
    await expect(reviewEncounter(db, "visit", prompt)).rejects.toThrow(
      failure === "history" ? "REVIEW_HISTORY_FAILED" : "REVIEW_SAVE_FAILED",
    );
    expect(rpc.mock.calls.filter(([fn]) => fn === "create_chart_findings")).toHaveLength(0);
    if (failure === "history") expect(localFetch).not.toHaveBeenCalled();
  });
  it("worker history failure releases its claim but does not finalize the visit", async () => {
    const { db, rpc, updates } = fakeDb(0, "history");
    await expect(reviewTick(db)).rejects.toThrow("CHART_REVIEW_FAILED");
    expect(updates).toContainEqual({ ai_claimed_at: null });
    expect(rpc.mock.calls.filter(([fn]) => fn === "create_chart_findings")).toHaveLength(0);
  });
  it("a successful later attempt saves the accepted result and finalizes once", async () => {
    const output = {
      encounter_id: "visit",
      em_review: null,
      procedure_review: [],
      diagnosis_review: [],
      modifier_review: [],
      documentation_gaps: [],
      overall_variance: "match",
      needs_human_attention: false,
    };
    vi.mocked(localFetch).mockResolvedValue(
      Response.json({
        content: [{ type: "tool_use", name: "submit_chart_review", input: output }],
        usage: { input_tokens: 10, output_tokens: 10 },
      }),
    );
    const { db, reviews, rpc, updates } = fakeDb(2);
    await reviewEncounter(db, "visit", prompt, Date.now() + 40_000);
    expect(localFetch).toHaveBeenCalledTimes(1);
    expect(reviews[0].valid).toBe(true);
    expect(rpc.mock.calls.filter(([fn]) => fn === "create_chart_findings")).toHaveLength(1);
    expect(updates).toHaveLength(0);
  });
});
