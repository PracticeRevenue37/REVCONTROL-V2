import { describe, expect, it } from "vitest";
import { assertTestTarget, assertTestApp } from "../tools/test-target";
const separate = {
  APP_ENV: "staging",
  TEST_SUPABASE_URL: "https://synthetic-test-only.supabase.co",
  TEST_SUPABASE_SERVICE_KEY: "test-sentinel",
  TEST_PROJECT_IS_DISPOSABLE: "1",
};
describe("separate test-project safety", () => {
  it("refuses every non-staging environment before target resolution", () => {
    for (const APP_ENV of [undefined, "", "development", "production", "Staging"])
      expect(() => assertTestTarget({ ...separate, APP_ENV })).toThrow("APP_ENV");
  });
  it("never falls back to production credentials", () =>
    expect(() =>
      assertTestTarget({
        SUPABASE_URL: separate.TEST_SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY: "sentinel",
      }),
    ).toThrow());
  it("refuses the known application projects", () => {
    for (const ref of ["mcqibmwriatitztyacyd", "nqybanhbkwngworihnfb"])
      expect(() =>
        assertTestTarget({ ...separate, TEST_SUPABASE_URL: `https://${ref}.supabase.co` }),
      ).toThrow("Known application project");
  });
  it("refuses a test URL identical to configured application backend", () =>
    expect(() =>
      assertTestTarget({ ...separate, SUPABASE_URL: separate.TEST_SUPABASE_URL }),
    ).toThrow());
  it("requires disposable-project confirmation", () =>
    expect(() => assertTestTarget({ ...separate, TEST_PROJECT_IS_DISPOSABLE: "" })).toThrow());
  it("permits a distinct explicitly confirmed test project", () =>
    expect(assertTestTarget(separate).url).toBe("https://synthetic-test-only.supabase.co"));
  it("refuses the production app and current preview", () => {
    for (const url of [
      "https://rcm-audit.lovable.app",
      "http://localhost:8080",
      "https://id-preview--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app",
    ])
      expect(() =>
        assertTestApp({
          ...separate,
          TEST_APP_URL: url,
          TEST_APP_BACKEND_URL: separate.TEST_SUPABASE_URL,
        }),
      ).toThrow();
  });
  it("requires explicit app/backend pairing", () =>
    expect(() =>
      assertTestApp({
        ...separate,
        TEST_APP_URL: "http://localhost:8099",
        TEST_APP_BACKEND_URL: "https://other.supabase.co",
      }),
    ).toThrow());
});
