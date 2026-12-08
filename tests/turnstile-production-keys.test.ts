import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const context = vi.hoisted(() => ({ request: undefined as Request | undefined }));

vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => context.request,
}));

import {
  TURNSTILE_TEST_SITE_KEY,
  isPreviewHost,
  turnstileSiteKey,
  usesTestKeys,
} from "@/lib/turnstile-keys";

const PREVIEW_URL = "https://id-preview--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app/";

beforeEach(() => {
  context.request = new Request(PREVIEW_URL);
  vi.stubEnv("APP_ENV", "production");
  vi.stubEnv("TURNSTILE_SITE_KEY", "synthetic-real-site-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  context.request = undefined;
});

describe("production never falls back to Turnstile test keys", () => {
  it("uses the real keys on a preview-looking host when APP_ENV is production", () => {
    expect(isPreviewHost(new URL(PREVIEW_URL).hostname)).toBe(true);
    expect(usesTestKeys()).toBe(false);
    expect(turnstileSiteKey()).toBe("synthetic-real-site-key");
  });

  it.each(["Production", "production ", "staging", undefined])(
    "keeps preview test keys when APP_ENV is %s, not exactly production",
    (environment) => {
      vi.stubEnv("APP_ENV", environment);
      expect(usesTestKeys()).toBe(true);
      expect(turnstileSiteKey()).toBe(TURNSTILE_TEST_SITE_KEY);
    },
  );
});
