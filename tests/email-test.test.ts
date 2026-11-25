import { describe, expect, it } from "vitest";
import { REPORT_TIMING, renderEmail } from "../src/lib/email-templates";

describe("email test button and timing", () => {
  it("maps unverified-domain provider codes to the friendly message", async () => {
    const { isDomainProblem, DOMAIN_UNVERIFIED } =
      await import("../src/backend/fns/email-test.server");
    expect(DOMAIN_UNVERIFIED).toBe("Sending domain not verified yet");
    expect(isDomainProblem("EMAIL_NOT_CONFIGURED")).toBe(true);
    expect(isDomainProblem("PROVIDER_REJECTED_403")).toBe(true);
    expect(isDomainProblem("PROVIDER_UNAVAILABLE")).toBe(false);
  }, 20_000);
  it("uses the single agreed report-timing sentence", () => {
    expect(REPORT_TIMING).toBe(
      "Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day.",
    );
    expect(renderEmail("welcome", { message: "PRIVATE_SUMMARY" }, "https://x.test").text).not.toContain("PRIVATE_SUMMARY");
  });
});
