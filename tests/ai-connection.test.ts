import { beforeEach, describe, expect, it, vi } from "vitest";
const promptModel = "claude-sonnet-4-5";
import { aiConnectionMessage } from "../src/lib/ai-connection";
import { productFlagDefaultOn } from "../src/lib/product-operations";

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), disclosure: vi.fn(), op: vi.fn() }));
vi.mock("../src/backend/fns/_shared/runtime.server", () => ({
  localFetch: mocks.fetch,
  phiKeyBytes: vi.fn(),
  makeDeno: () => ({
    Deno: { env: { get: (key: string) => process.env[key] }, serve: vi.fn() },
    getHandler: vi.fn(),
  }),
}));
vi.mock("../src/backend/fns/_shared/disclosure.server", () => ({
  guardDisclosure: mocks.disclosure,
}));
vi.mock("../src/backend/fns/_shared/ops-events.server", () => ({ recordOp: mocks.op }));
import { aiPreflight } from "../src/backend/fns/chart-review.server";
import * as summaryUsage from "../src/backend/fns/_shared/summary-usage.server";
import { checkNumbers, narrate } from "../src/backend/fns/run-audit.server";
import { BUILD_ID } from "../src/backend/fns/_shared/build-id.server";

function db() {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "synthetic-prompt",
                version: 1,
                body: "Synthetic summary instruction",
                model: "obsolete-model",
              },
            }),
          }),
        }),
      }),
    }),
  };
}
beforeEach(() => {
  vi.restoreAllMocks();
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic-test-credential");
  vi.stubEnv("ANTHROPIC_MODEL", "obsolete-override");
  vi.stubEnv("ANTHROPIC_REVIEW_MODEL", "obsolete-override");
  mocks.fetch.mockReset();
  mocks.disclosure.mockReset();
  mocks.op.mockReset();
});
describe("Claude shared configuration and synthetic probe", () => {
  it("defaults the new Product control OFF", () =>
    expect(productFlagDefaultOn("ai_connection_test")).toBe(false));
  it("uses the selected active prompt model and only a fixed non-patient ping", async () => {
    mocks.fetch.mockResolvedValue(new Response("{}", { status: 200 }));
    expect(await aiPreflight(mocks.fetch, promptModel)).toEqual({ ok: true, code: "OK" });
    const [url, request] = mocks.fetch.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(JSON.parse(request.body)).toEqual({
      model: promptModel,
      max_tokens: 1,
      messages: [{ role: "user", content: "ping" }],
    });
  });
  it.each([400, 401, 402, 403, 404, 429, 500, 529])(
    "returns a fixed code, never the response body, on %s",
    async (status) => {
      mocks.fetch.mockResolvedValue(new Response("synthetic-private-provider-body", { status }));
      const result = await aiPreflight(mocks.fetch, promptModel);
      expect(result).toEqual({ ok: false, code: `HTTP_${status}` });
      expect(aiConnectionMessage(result.code)).not.toContain("synthetic-private-provider-body");
    },
  );
  it("does not send a request without a key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await aiPreflight(mocks.fetch)).toEqual({ ok: false, code: "NO_KEY" });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("discards exception text for network failures", async () => {
    mocks.fetch.mockRejectedValue(new Error("synthetic-private-error"));
    expect(await aiPreflight(mocks.fetch, promptModel)).toEqual({ ok: false, code: "NETWORK" });
  });
});
describe("report summary synthetic regression", () => {
  const payload = { meta: { practice: "SYNTHETIC TEST", tier: 1 }, headline: { usd: 861.02 } };
  it("uses active prompt metadata instead of environment overrides", async () => {
    vi.spyOn(summaryUsage, "summaryUsageFetch").mockReturnValue(mocks.fetch);
    mocks.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [
            {
              type: "tool_use",
              name: "submit_report_summary",
              input: {
                paragraphs: ["Revenue opportunity is $861."],
                next_steps: [],
              },
            },
          ],
        }),
      ),
    );
    const result = await narrate(db() as never, payload);
    expect(result).toMatchObject({
      source: "claude",
      model: "obsolete-model",
      paragraphs: ["Revenue opportunity is $861."],
    });
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body).model).toBe("obsolete-model");
    expect(mocks.disclosure).toHaveBeenCalled();
  });
  it("rejects invented dollars and uses a labelled template without changing dollars", async () => {
    vi.spyOn(summaryUsage, "summaryUsageFetch").mockReturnValue(mocks.fetch);
    mocks.fetch.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            content: [
              {
                type: "tool_use",
                name: "submit_report_summary",
                input: {
                  paragraphs: ["Revenue opportunity is $999,999."],
                  next_steps: [],
                },
              },
            ],
          }),
        ),
    );
    const result = await narrate(db() as never, payload);
    expect(result.source).toBe("template");
    expect(result.paragraphs.join(" ")).toContain("$861");
    expect(result.paragraphs.join(" ")).not.toContain("$999,999");
    expect(result.number_check.every((attempt) => !attempt.ok)).toBe(true);
    expect(payload.headline.usd).toBe(861.02);
    expect(checkNumbers("$999,999", { headline_usd: 861.02 }).ok).toBe(false);
  });
  it("uses a labelled template on rejected credentials without exposing errors", async () => {
    vi.spyOn(summaryUsage, "summaryUsageFetch").mockReturnValue(mocks.fetch);
    mocks.fetch.mockImplementation(
      async () => new Response("synthetic-private-provider-body", { status: 401 }),
    );
    const runId = "00000000-0000-4000-8000-000000000001";
    const result = await narrate(db() as never, payload, runId);
    expect(result.source).toBe("template");
    expect(result.next_steps).toEqual([]);
    expect(mocks.fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(JSON.stringify(result)).not.toContain("synthetic-private-provider-body");
    expect(result).toMatchObject({
      model: "obsolete-model",
      prompt_id: "synthetic-prompt",
      prompt_version: 1,
    });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.op).toHaveBeenCalledWith("ai_narrative", false, "HTTP_401", runId, BUILD_ID);
  });
  it("records rejected numeric output as failure, not HTTP success", async () => {
    vi.spyOn(summaryUsage, "summaryUsageFetch").mockReturnValue(mocks.fetch);
    mocks.fetch.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            content: [
              {
                type: "tool_use",
                name: "submit_report_summary",
                input: { paragraphs: ["$999,999"], next_steps: [] },
              },
            ],
          }),
        ),
    );
    const payload = {
      headline: { usd: 861.02, buckets: { underpayments: 861.02 }, compliance: {} },
      findings: [],
      kpis: [],
      denials: { by_payer: [] },
    } as never;
    expect((await narrate(db() as never, payload)).source).toBe("template");
    expect(mocks.op).toHaveBeenCalledTimes(1);
    expect(mocks.op).toHaveBeenCalledWith("ai_narrative", false, "NUMBER_CHECK_FAILED", undefined, BUILD_ID);
  });
  it("rejects a missing headline even when every stated number is allowed", async () => {
    vi.spyOn(summaryUsage, "summaryUsageFetch").mockReturnValue(mocks.fetch);
    mocks.fetch.mockImplementation(async () => new Response(JSON.stringify({
      content: [{ type: "tool_use", name: "submit_report_summary",
        input: { paragraphs: ["Review balances over 90 days."], next_steps: [] } }],
    })));
    const result = await narrate(db() as never, payload);
    expect(result.source).toBe("template");
    expect(result.number_check).toEqual([
      { ok: false, bad: ["headline_missing"] }, { ok: false, bad: ["headline_missing"] },
    ]);
  });
  it.each([
    ["SUMMARY_TRUNCATED", { stop_reason: "max_tokens", content: [] }],
    ["SUMMARY_FIELDS_INVALID", { content: [{ type: "tool_use", name: "submit_report_summary", input: { paragraphs: [] } }] }],
  ])("falls back after two %s replies, never accepts invalid output", async (code, reply) => {
    vi.spyOn(summaryUsage, "summaryUsageFetch").mockReturnValue(mocks.fetch);
    mocks.fetch.mockImplementation(async () => new Response(JSON.stringify(reply)));
    const result = await narrate(db() as never, payload);
    expect(result.source).toBe("template");
    expect(result.number_check).toEqual([{ ok: false, error: code }, { ok: false, error: code }]);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.op).toHaveBeenCalledWith("ai_narrative", false, code, undefined, BUILD_ID);
  });
});
