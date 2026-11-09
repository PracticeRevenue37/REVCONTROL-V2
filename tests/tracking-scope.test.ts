import { describe, it, expect } from "vitest";
import { tagsAllowed } from "@/lib/tracking";

describe("Google Tag Manager scope", () => {
  it("loads on a listed public page for a signed-out visitor who consented", () => {
    expect(tagsAllowed("/", false, true, true, "GTM-X")).toBe(true);
  });
  it("never loads for a signed-in visitor, even on the homepage", () => {
    expect(tagsAllowed("/", true, true, true, "GTM-X")).toBe(false);
  });
  it("never loads on signed-in areas or the sign-in page", () => {
    for (const p of ["/portal", "/portal/reports", "/admin", "/login", "/mfa", "/signup"])
      expect(tagsAllowed(p, false, true, true, "GTM-X")).toBe(false);
  });
  it("needs consent and production", () => {
    expect(tagsAllowed("/", false, false, true, "GTM-X")).toBe(false);
    expect(tagsAllowed("/", false, true, false, "GTM-X")).toBe(false);
  });
});
