import { describe, expect, it, vi, afterEach } from "vitest";
import { parseAppEnv } from "@/lib/app-env";
import { stagingAllows, deliver } from "@/backend/fns/email-delivery.server";
import { stagingActionAllowed, handleStagingData } from "@/backend/fns/staging-data.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("environment separation", () => {
  it("unset or unknown APP_ENV means production", () => {
    expect(parseAppEnv(undefined)).toBe("production");
    expect(parseAppEnv("prod")).toBe("production");
    expect(parseAppEnv("STAGING")).toBe("staging");
  });
  it("seed/reset refuse in production", async () => {
    expect(stagingActionAllowed("production")).toBe(false);
    expect(stagingActionAllowed(undefined)).toBe(false);
    expect(stagingActionAllowed("staging")).toBe(true);
    vi.stubEnv("APP_ENV", "production");
    const r = await handleStagingData(
      new Request("http://x/", { method: "POST", body: '{"action":"seed"}' }),
    );
    expect(r.status).toBe(403);
    expect((await r.json()).code).toBe("PRODUCTION_REFUSED");
  });
  it("staging never emails customers", async () => {
    vi.stubEnv("APP_ENV", "staging");
    vi.stubEnv("STAGING_EMAIL_ALLOWLIST", "@revlens.test");
    const f = vi.spyOn(globalThis, "fetch");
    const r = await deliver({ to: "owner@realpractice.com", subject: "s", html: "<p>x</p>" });
    expect(r).toEqual({ ok: false, code: "STAGING_SUPPRESSED" });
    expect(f).not.toHaveBeenCalled();
    expect(stagingAllows("qa@revlens.test", "@revlens.test")).toBe(true);
    expect(stagingAllows("qa@revlens.test", "")).toBe(false);
  });
});
