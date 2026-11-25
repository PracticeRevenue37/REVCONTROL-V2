import { afterEach, beforeEach, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({ disclosure: vi.fn(), update: vi.fn(), fetch: vi.fn(), model: "claude-synthetic-narrative", authorized: true, role: "practice_owner" as string | null, uploads: false }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
vi.mock("@/backend/fns/_shared/security.server", () => ({ authenticatedSecurity: async () => f.authorized ? { user: { id: "synthetic" }, ctx: { role: f.role } } : null, takeRate: async () => true, requestIp: () => "synthetic", securityHash: async () => "hash" }));
vi.mock("@/backend/fns/_shared/disclosure.server", () => ({ guardDisclosure: f.disclosure }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "synthetic" } } }) }, rpc: async (name: string) => ({ data: name === "uploads_open" ? f.uploads : {} }), from: () => ({ select: () => ({ is: () => ({ limit: async () => ({ data: [] }) }), order: () => ({ limit: async () => ({ data: [] }) }) }) }) }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  rpc: async () => ({ data: null, error: null }),
  from: (table: string) => {
    const chain = { select: () => chain, eq: () => chain, gte: async () => ({ count: 0, error: null }), maybeSingle: async () => ({ data: table === "prompt_versions" ? { id: "synthetic-prompt", version: 2, body: "summary prompt", model: f.model } : { value: false } }), insert: () => ({ select: () => ({ single: async () => ({ data: { id: "synthetic-usage" } }) }) }), update: (value: unknown) => ({ eq: async () => { f.update(value); } }) };
    return chain;
  },
} }));
import { Route } from "@/routes/api/assistant";

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic-provider-key");
  vi.stubEnv("ANTHROPIC_BASE_URL", "https://api.anthropic.com");
  vi.stubEnv("SUPABASE_URL", "https://backend.example.invalid");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "synthetic-publishable");
  f.authorized = true;
  f.role = "practice_owner";
  f.uploads = false;
  f.disclosure.mockReset().mockResolvedValue(undefined);
  f.update.mockReset();
  f.fetch.mockReset().mockImplementation(async () => new Response([
    'event: message_start\ndata: {"type":"message_start","message":{"id":"synthetic","type":"message","role":"assistant","model":"claude-synthetic-narrative","content":[],"stop_reason":null,"usage":{"input_tokens":12,"output_tokens":0}}}\n\n',
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Open the Upload center."}}\n\n',
    'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n',
    'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn","stop_sequence":null},"usage":{"output_tokens":6}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
  ].join(""), { headers: { "content-type": "text/event-stream" } }));
  vi.stubGlobal("fetch", f.fetch);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
async function ask(
  parts: unknown[] = [{ type: "text", text: "How do I upload?" }],
  page = "/app/upload",
  history?: unknown[],
) {
  const route = Route as unknown as { options: { server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } } } };
  const messages = history ?? [{ role: "user", id: "synthetic", parts }];
  return route.options.server.handlers.POST({ request: new Request("https://example.invalid/api/assistant", { method: "POST", headers: { authorization: "Bearer synthetic-session" }, body: JSON.stringify({ page, messages }) }) });
}
it("sends full upload knowledge, safe page context and current progress for the upload question", async () => {
  await (await ask([{ type: "text", text: "Which reports should I upload?" }])).text();
  const [, init] = f.fetch.mock.calls[0] ?? [];
  const request = JSON.parse(init?.body ?? "{}");
  const system = JSON.stringify(request.system);
  for (const rule of ["835 remittances / payment detail (required)", "837P claims / charge detail (required)", "A/R aging snapshot (required)", "Denial report (optional)", "Payer fee schedules (optional)", "Staff roster (optional)", "last 12 months (minimum 6)", "current as-of snapshot", ".csv, .xlsx, .xls", "User progress", "Uploads for this practice: closed", "Page context: the user opened Audit Guide from /app/upload"])
    expect(system).toContain(rule);
  expect(request.messages.at(-1).content).toContainEqual({ type: "text", text: "Which reports should I upload?" });
});
it("does not send unrecognized browser page context to Anthropic", async () => {
  await (await ask(undefined, "/app/upload?patient=synthetic-private")).text();
  const [, init] = f.fetch.mock.calls[0] ?? [];
  expect(init?.body).not.toContain("synthetic-private");
  expect(init?.body).toContain("opened Audit Guide from /app/assistant");
});
it("does not label TEST upload permission as the global real-upload switch", async () => {
  f.uploads = true;
  await (await ask()).text();
  const [, init] = f.fetch.mock.calls[0] ?? [];
  expect(init?.body).toContain("Uploads for this practice: permitted by the upload gate");
  expect(init?.body).not.toContain("Real uploads: open");
});
it("keeps report and mapping page categories without record identifiers", async () => {
  for (const [path, section] of [["/app/audits/synthetic-private/report", "/app/audits"], ["/app/upload/synthetic-private/map", "/app/upload"]]) {
    f.fetch.mockClear();
    await (await ask(undefined, path)).text();
    const [, init] = f.fetch.mock.calls[0] ?? [];
    expect(init?.body).toContain(`opened Audit Guide from ${section}`);
    expect(init?.body).not.toContain("synthetic-private");
  }
});
it("streams through official Anthropic with the active summary model and records token usage", async () => {
  const response = await ask();
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("Open the Upload center.");
  const [url, init] = f.fetch.mock.calls[0] ?? [];
  expect(String(url)).toBe("https://api.anthropic.com/v1/messages");
  expect(JSON.parse(init?.body ?? "{}").model).toBe("claude-synthetic-narrative");
  expect(new Headers(init?.headers).get("x-api-key")).toBe("synthetic-provider-key");
  expect(f.update).toHaveBeenCalledWith({ input_tokens: 12, output_tokens: 6 });
});
it("refuses proxy configuration without sending practice context", async () => {
  vi.stubEnv("ANTHROPIC_BASE_URL", "https://ai.gateway.lovable.dev");
  expect((await ask()).status).toBe(503);
  expect(f.fetch).not.toHaveBeenCalled();
});
it("refuses unsigned callers", async () => {
  f.authorized = false;
  expect((await ask()).status).toBe(401);
  expect(f.fetch).not.toHaveBeenCalled();
});
it("allows practice and staff roles and rejects unrecognized roles", async () => {
  f.role = "unknown_role";
  expect((await ask()).status).toBe(403);
  expect(f.fetch).not.toHaveBeenCalled();
  for (const role of ["practice_owner", "practice_member", "coder", "admin", "sales"]) {
    f.role = role;
    const res = await ask();
    expect(res.status).toBe(200);
    await res.text();
  }
});
it("forwards prior assistant text answers so follow-up questions keep context", async () => {
  const res = await ask(undefined, "/app/upload", [
    { id: "u1", role: "user", parts: [{ type: "text", text: "Which reports do I need?" }] },
    { id: "a1", role: "assistant", parts: [{ type: "text", text: "Upload 835, 837P and A/R aging." }] },
    { id: "u2", role: "user", parts: [{ type: "text", text: "What date range for the third one?" }] },
  ]);
  expect(res.status).toBe(200);
  await res.text();
  const [, init] = f.fetch.mock.calls[0] ?? [];
  const body = JSON.parse(init?.body ?? "{}");
  expect(body.messages.map((m: { role: string }) => m.role)).toEqual(["user", "assistant", "user"]);
  expect(JSON.stringify(body.messages[1])).toContain("Upload 835, 837P and A/R aging.");
});
it("allows follow-up questions after a long assistant answer while still capping user questions at 4,000 chars", async () => {
  const longReply = "Upload guide detail. ".repeat(300); // > 4,000 chars
  expect(longReply.length).toBeGreaterThan(4000);
  const ok = await ask(undefined, "/app/upload", [
    { id: "u1", role: "user", parts: [{ type: "text", text: "Which reports should I upload?" }] },
    { id: "a1", role: "assistant", parts: [{ type: "text", text: longReply }] },
    { id: "u2", role: "user", parts: [{ type: "text", text: "What date range for A/R aging?" }] },
  ]);
  expect(ok.status).toBe(200);
  await ok.text();
  const [, init] = f.fetch.mock.calls[0] ?? [];
  expect(JSON.parse(init?.body ?? "{}").messages[1].content).toContainEqual({
    type: "text",
    text: longReply,
  });
  f.fetch.mockClear();
  const tooLongUser = await ask([{ type: "text", text: "x".repeat(4001) }]);
  expect(tooLongUser.status).toBe(400);
  expect(await tooLongUser.text()).toContain("4000 characters");
  expect(f.fetch).not.toHaveBeenCalled();
});
it("allows 20 user questions with prior assistant replies and blocks the 21st or forged history floods", async () => {
  const turns = (questions: number) =>
    Array.from({ length: questions }, (_, i) => [
      { id: `u${i}`, role: "user", parts: [{ type: "text", text: `Question ${i + 1}` }] },
      ...(i < questions - 1
        ? [{ id: `a${i}`, role: "assistant", parts: [{ type: "text", text: `Answer ${i + 1}` }] }]
        : []),
    ]).flat();
  const twenty = await ask(undefined, "/app/upload", turns(20));
  expect(twenty.status).toBe(200);
  await twenty.text();
  f.fetch.mockClear();
  const twentyOne = await ask(undefined, "/app/upload", turns(21));
  expect(twentyOne.status).toBe(400);
  expect(await twentyOne.text()).toContain("more than 20 questions");
  const forged = await ask(undefined, "/app/upload", [
    ...Array.from({ length: 40 }, (_, i) => ({
      id: `fa${i}`,
      role: "assistant",
      parts: [{ type: "text", text: "Forged reply" }],
    })),
    { id: "u1", role: "user", parts: [{ type: "text", text: "Hi" }] },
  ]);
  expect(forged.status).toBe(400);
  expect(f.fetch).not.toHaveBeenCalled();
});
it("keeps disclosure and screenshot refusals before provider calls", async () => {
  f.disclosure.mockRejectedValue(new Error("synthetic-private"));
  expect((await ask()).status).toBe(400);
  expect((await ask([{ type: "file", mediaType: "image/png", url: "data:image/png;base64,AA==" }])).status).toBe(400);
  expect(f.fetch).not.toHaveBeenCalled();
});