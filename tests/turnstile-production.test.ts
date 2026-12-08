import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const context = vi.hoisted(() => ({ preview: false }));
vi.mock("@/lib/turnstile-keys", () => ({
  TURNSTILE_TEST_SECRET: "synthetic-preview-secret",
  usesTestKeys: () => context.preview,
  turnstileSiteKey: () => context.preview ? "synthetic-preview-site" : process.env["TURNSTILE_SITE_KEY"] || "",
}));
import { authTurnstileOk, turnstileEnabled } from "@/lib/turnstile.server";

beforeEach(() => {
  context.preview = false;
  vi.stubEnv("APP_ENV", "production");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "synthetic-secret");
  vi.stubEnv("TURNSTILE_SITE_KEY", "synthetic-site");
  vi.stubEnv("SUPABASE_URL", undefined);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: true })));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Turnstile production configuration gate", () => {
  it("blocks production signup and login when the secret is missing", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", undefined);
    expect(turnstileEnabled()).toBe(true);
    expect(await authTurnstileOk("synthetic-token")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("blocks production signup and login when the site key is missing", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", undefined);
    expect(turnstileEnabled()).toBe(true);
    expect(await authTurnstileOk("synthetic-token")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([undefined, "development", "staging", "test", "Production", "production "])(
    "keeps the existing missing-key behavior when APP_ENV is %s", async (environment) => {
      vi.stubEnv("APP_ENV", environment);
      vi.stubEnv("TURNSTILE_SECRET_KEY", undefined);
      vi.stubEnv("TURNSTILE_SITE_KEY", undefined);
      expect(turnstileEnabled()).toBe(false);
      expect(await authTurnstileOk(undefined)).toBe(true);
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it("retains preview test-key verification even with production and no real keys", async () => {
    context.preview = true;
    vi.stubEnv("TURNSTILE_SECRET_KEY", undefined);
    vi.stubEnv("TURNSTILE_SITE_KEY", undefined);
    expect(turnstileEnabled()).toBe(true);
    expect(await authTurnstileOk("synthetic-token")).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("still rejects a missing token when production keys are configured", async () => {
    expect(await authTurnstileOk(undefined)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("verifies a configured production token with siteverify", async () => {
    expect(await authTurnstileOk("synthetic-token")).toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST" }),
    );
  });
});