import { afterEach, beforeEach, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({ disclosure: vi.fn(), update: vi.fn(), fetch: vi.fn(), model: "claude-synthetic-narrative", authorized: true }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
vi.mock("@/backend/fns/_shared/security.server", () => ({ authenticatedSecurity: async () => f.authorized ? { user: { id: "synthetic" } } : null, takeRate: async () => true, requestIp: () => "synthetic", securityHash: async () => "hash" }));
vi.mock("@/backend/fns/_shared/disclosure.server", () => ({ guardDisclosure: f.disclosure }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "synthetic" } } }) }, rpc: async () => ({ data: {} }), from: () => ({ select: () => ({ is: () => ({ limit: async () => ({ data: [] }) }), order: () => ({ limit: async () => ({ data: [] }) }) }) }) }) }));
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
async function ask(parts: unknown[] = [{ type: "text", text: "How do I upload?" }], page = "/app/upload") {
  const route = Route as unknown as { options: { server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } } } };
  return route.options.server.handlers.POST({ request: new Request("https://example.invalid/api/assistant", { method: "POST", headers: { authorization: "Bearer synthetic-session" }, body: JSON.stringify({ page, messages: [{ role: "user", id: "synthetic", parts }] }) }) });
}
it("sends full upload knowledge, safe page context and current progress for the upload question", async () => {
  await (await ask([{ type: "text", text: "Which reports should I upload?" }])).text();
  const [, init] = f.fetch.mock.calls[0] ?? [];
  const request = JSON.parse(init?.body ?? "{}");
  const system = JSON.stringify(request.system);
  for (const rule of ["835 remittances / payment detail (required)", "837P claims / charge detail (required)", "A/R aging snapshot (required)", "Denial report (optional)", "last 12 months (minimum 6)", "current as-of snapshot", ".csv, .xlsx, .xls", "User progress", "Real uploads: closed", "Page context: the user opened Audit Guide from /app/upload"])
    expect(system).toContain(rule);
  expect(request.messages.at(-1).content).toContainEqual({ type: "text", text: "Which reports should I upload?" });
});
it("does not send unrecognized browser page context to Anthropic", async () => {
  await (await ask(undefined, "/app/upload?patient=synthetic-private")).text();
  const [, init] = f.fetch.mock.calls[0] ?? [];
  expect(init?.body).not.toContain("synthetic-private");
  expect(init?.body).toContain("opened Audit Guide from /app/assistant");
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
it("keeps disclosure and screenshot refusals before provider calls", async () => {
  f.disclosure.mockRejectedValue(new Error("synthetic-private"));
  expect((await ask()).status).toBe(400);
  expect((await ask([{ type: "file", mediaType: "image/png", url: "data:image/png;base64,AA==" }])).status).toBe(400);
  expect(f.fetch).not.toHaveBeenCalled();
});