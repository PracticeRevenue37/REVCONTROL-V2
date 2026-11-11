import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ admin: true, aal: "aal2", fail: false, reads: [] as string[] }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "synthetic-admin" } } }),
      getClaims: async () => ({ data: { claims: { aal: state.aal } } }),
    },
    rpc: async (name: string) => ({
      data: name === "is_admin" ? state.admin : name === "staff_mfa_required" ? true : [],
      error: null,
    }),
    from: (table: string) => {
      state.reads.push(table);
      const data: Record<string, unknown[]> = {
        audit_runs: [
          {
            id: "audit",
            tier: 2,
            status: "complete",
            created_at: new Date().toISOString(),
            finished_at: new Date().toISOString(),
          },
        ],
        sample_encounters: [{ id: "visit", run_id: "audit", review_status: "qa_complete" }],
        ai_reviews: [
          {
            id: "review",
            sample_encounter_id: "visit",
            valid: true,
            created_at: new Date().toISOString(),
            latency_ms: 1900,
            input_tokens: 1_000_000,
            output_tokens: 100_000,
          },
        ],
        qa_review_sessions: [
          {
            id: "timing",
            encounter_id: "visit",
            active_seconds: 120,
            completed_at: new Date().toISOString(),
          },
        ],
        engine_settings: [
          { key: "cost.token_price_input_per_mtok", value: 3 },
          { key: "cost.token_price_output_per_mtok", value: 15 },
          { key: "cost.coder_cost_per_minute", value: 0.75 },
        ],
      };
      const result = {
        data: data[table] ?? [],
        error: state.fail && table === "qa_review_sessions" ? { code: "synthetic" } : null,
        count: 0,
      };
      const query = {
        select: () => query,
        order: () => query,
        range: () => query,
        gte: () => query,
        eq: () => query,
        in: () => query,
        or: () => query,
        limit: () => query,
        gt: () => query,
        maybeSingle: async () => ({ data: null, error: null }),
        then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
      };
      return query;
    },
  }),
}));
vi.mock("../src/backend/fns/_shared/health.server", () => ({ checkHealth: async () => null }));
import { handleAdminControl } from "../src/backend/fns/admin-control.server";
const request = (signedIn = true) =>
  new Request("http://localhost/api/public/admin-control", {
    method: "POST",
    headers: signedIn ? { Authorization: "Bearer synthetic-session" } : {},
    body: JSON.stringify({ action: "metrics" }),
  });
beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://synthetic-backend");
  vi.stubEnv("SUPABASE_ANON_KEY", "synthetic-public");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  state.admin = true;
  state.aal = "aal2";
  state.fail = false;
  state.reads = [];
});
it("rejects signed-out, non-admin and unverified callers before reading costs", async () => {
  expect((await handleAdminControl(request(false))).status).toBe(401);
  state.admin = false;
  expect((await handleAdminControl(request())).status).toBe(403);
  state.admin = true;
  state.aal = "aal1";
  expect((await handleAdminControl(request())).status).toBe(403);
  expect(state.reads).toEqual([]);
});
it("reads linked measurements and returns only cost aggregates", async () => {
  const response = await handleAdminControl(request());
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.auditCosts.tier2PerAudit).toBe(6);
  expect(body.aiMetrics.p95Ms).toBe(1900);
  expect(JSON.stringify(body)).not.toContain('"sample_encounter_id"');
  expect(JSON.stringify(body)).not.toContain('"input_tokens"');
  expect(JSON.stringify(body)).not.toContain('"visit"');
});
it("marks measurement query failures unavailable instead of zero cost", async () => {
  state.fail = true;
  const body = await (await handleAdminControl(request())).json();
  expect(body.auditCosts).toBeNull();
  expect(body.unavailable).toContain("Audit cost measurements");
});
