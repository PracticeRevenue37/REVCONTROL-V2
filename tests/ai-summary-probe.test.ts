import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SUMMARY_TOOL } from "@/lib/ai-output";
import { aiSummaryTestMessage } from "@/lib/ai-connection";

const env: Record<string, string> = { CHART_REVIEW_TEST: "1", ANTHROPIC_API_KEY: "synthetic" };
(globalThis as unknown as { Deno: unknown }).Deno = {
  env: { get: (k: string) => env[k] },
  serve: () => {},
};
let probe: (f?: typeof fetch, m?: string | null) => Promise<{ ok: boolean; code: string }>;
beforeAll(async () => {
  // The module reads process.env via makeDeno, not globalThis.Deno; stub it so CI without secrets matches.
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic");
  vi.stubEnv("CHART_REVIEW_TEST", "1");
  vi.stubEnv("ANTHROPIC_BASE_URL", undefined);
  ({ aiSummaryProbe: probe } = await import("../src/backend/fns/chart-review.server"));
});
const reply = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const run = (f: typeof fetch) => probe(f, "claude-sonnet-5-5");
const tool = (input: unknown) => ({ content: [{ type: "tool_use", name: SUMMARY_TOOL, input }] });

describe("admin summary format test", () => {
  it("OK on a valid tool reply", async () =>
    expect(await run(reply(tool({ paragraphs: ["Opportunity is $1,000."], next_steps: ["a"] })))).toEqual({ ok: true, code: "OK" }));
  it("rejects invented numbers in an otherwise valid summary", async () =>
    expect(await run(reply(tool({ paragraphs: ["Opportunity is $1,000; unpaid balances are $999,999."], next_steps: [] })))).toEqual({ ok: false, code: "NUMBER_CHECK_FAILED" }));
  it("rejects a missing headline even with allowed numbers", async () =>
    expect(await run(reply(tool({ paragraphs: ["Review $600 in denials."], next_steps: [] })))).toEqual({ ok: false, code: "NUMBER_CHECK_FAILED" }));
  it("SUMMARY_TRUNCATED", async () =>
    expect((await run(reply({ stop_reason: "max_tokens", content: [] }))).code).toBe("SUMMARY_TRUNCATED"));
  it("SUMMARY_EXTRA_TEXT", async () =>
    expect((await run(reply({ content: [{ type: "text", text: "hi" }] }))).code).toBe("SUMMARY_EXTRA_TEXT"));
  it("SUMMARY_NO_TOOL", async () =>
    expect((await run(reply({ content: [] }))).code).toBe("SUMMARY_NO_TOOL"));
  it("SUMMARY_FIELDS_INVALID", async () =>
    expect((await run(reply(tool({ wrong: 1 })))).code).toBe("SUMMARY_FIELDS_INVALID"));
  it("HTTP error code", async () =>
    expect(await run(reply({}, 400))).toEqual({ ok: false, code: "HTTP_400" }));
  it("sends the real strict summary tool with made-up figures only, one call", async () => {
    const f = reply(tool({}));
    await run(f);
    expect(vi.mocked(f)).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body));
    expect(body.tools[0]).toMatchObject({ name: SUMMARY_TOOL, strict: true });
    expect(body.messages[0].content).toContain("synthetic_test");
    expect(body.messages[0].content).toContain("$1,000");
  });
  it("message always shows the code", () => {
    expect(aiSummaryTestMessage("SUMMARY_NO_TOOL")).toContain("SUMMARY_NO_TOOL");
    expect(aiSummaryTestMessage("HTTP_429")).toContain("HTTP_429");
  });
});

afterAll(() => vi.unstubAllEnvs());
