import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const env: Record<string, string> = { CHART_REVIEW_TEST: "1", ANTHROPIC_API_KEY: "synthetic" };
(
  globalThis as typeof globalThis & {
    Deno: { env: { get: (k: string) => string | undefined }; serve: () => void };
  }
).Deno = { env: { get: (k: string) => env[k] }, serve: () => {} };
let probe: (f?: typeof fetch, model?: string | null) => Promise<{ ok: boolean; code: string }>;
const aiPreflight = (f?: typeof fetch) => probe(f, "claude-sonnet-4-5");
beforeAll(async () => {
  // The module reads process.env via makeDeno, not globalThis.Deno; stub it so CI without secrets matches.
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic");
  vi.stubEnv("CHART_REVIEW_TEST", "1");
  vi.stubEnv("ANTHROPIC_BASE_URL", undefined);
  ({ aiPreflight: probe } = await import("../src/backend/fns/chart-review.server"));
});
const reply = (status: number) =>
  vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("{}", { status }),
  ) as unknown as typeof fetch;

describe("Tier 2 AI preflight", () => {
  it("passes on 200", async () =>
    expect(await aiPreflight(reply(200))).toEqual({ ok: true, code: "OK" }));
  it("fails on 401 (rejected key)", async () =>
    expect(await aiPreflight(reply(401))).toEqual({ ok: false, code: "HTTP_401" }));
  it("fails on 404 (unknown model)", async () =>
    expect(await aiPreflight(reply(404))).toEqual({ ok: false, code: "HTTP_404" }));
  it("fails on timeout", async () => {
    const f = vi.fn(async () => {
      throw new DOMException("timed out", "TimeoutError");
    }) as unknown as typeof fetch;
    expect(await aiPreflight(f)).toEqual({ ok: false, code: "TIMEOUT" });
  });
  it("sends only a synthetic ping", async () => {
    const f = reply(200);
    await aiPreflight(f);
    expect(JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body)).messages).toEqual([
      { role: "user", content: "ping" },
    ]);
  });
  it("database refuses start without a recent passing preflight, and keeps the 1-hour rule", () => {
    const sql = readFileSync(
      "supabase-source/migrations/0127_tier2_ai_preflight_required.sql",
      "utf8",
    );
    expect(sql).toContain(
      "action = 'tier2_ai_preflight_ok' and entity_id = p_run and at > now() - interval '5 minutes'",
    );
    expect(sql).toContain("ops:ai_%:failed%' and at > now() - interval '1 hour'");
  });
});

afterAll(() => vi.unstubAllEnvs());
