import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { anthropicMessagesUrl, isDirectAnthropicBase, ANTHROPIC_BASE_NOT_ALLOWED } from "@/backend/fns/_shared/anthropic-url.server";

describe("direct Anthropic host allowlist", () => {
  it.each([undefined, null, "https://api.anthropic.com", "https://api.anthropic.com/"])("accepts %s", base => {
    expect(isDirectAnthropicBase(base)).toBe(true);
    expect(anthropicMessagesUrl(base)).toBe("https://api.anthropic.com/v1/messages");
  });
  it.each([
    "http://api.anthropic.com", "https://gateway.example.test", "https://api.anthropic.com.evil.test",
    "https://api.anthropic.com:8443", "https://user:pw@api.anthropic.com", "https://api.anthropic.com/proxy",
    "https://api.anthropic.com/?x=1", "https://api.anthropic.com/#x", "not a url", "",
  ])("rejects %s without echoing the value", base => {
    expect(isDirectAnthropicBase(base)).toBe(false);
    let message = "";
    try { anthropicMessagesUrl(base); } catch (e) { message = (e as Error).message; }
    expect(message).toBe(ANTHROPIC_BASE_NOT_ALLOWED);
  });
  it("matches the Audit Guide route rule", () => {
    const route = readFileSync("src/routes/api/assistant.ts", "utf8");
    expect(route).toContain('base.hostname !== "api.anthropic.com"');
  });
  it("all four call sites use the allowlist and none builds the URL from the environment", () => {
    const chart = readFileSync("src/backend/fns/chart-review.server.ts", "utf8");
    const audit = readFileSync("src/backend/fns/run-audit.server.ts", "utf8");
    expect(chart.match(/anthropicMessagesUrl\(Deno\.env\.get\("ANTHROPIC_BASE_URL"\)\)/g)).toHaveLength(3);
    expect(audit.match(/anthropicMessagesUrl\(Deno\.env\.get\("ANTHROPIC_BASE_URL"\)\)/g)).toHaveLength(1);
    for (const src of [chart, audit]) expect(src).not.toMatch(/ANTHROPIC_BASE_URL"\) \?\?/);
  });
});
