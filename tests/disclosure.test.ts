import { describe, expect, it } from "vitest";
import { disclosureViolation } from "../src/backend/fns/_shared/disclosure.server";
describe("outbound disclosure rules", () => {
  it.each(["synthetic@example.test", "(555) 123-4567", "123 Synthetic Street"])(
    "blocks residual contact identifiers at the AI boundary: %s",
    (text) => {
      expect(disclosureViolation(text, "ai")).toBe(true);
    },
  );
  it("preserves clinical codes and redacted placeholders", () => {
    expect(disclosureViolation("CPT 99213, 30 minutes; email: [REDACTED]", "ai")).toBe(false);
  });
  it("blocks dollar details in emails", () =>
    expect(disclosureViolation("Recovered $1200", "email")).toBe(true));
  it("blocks PHI field names and DOB", () =>
    expect(disclosureViolation("DOB: 01/02/1980", "ai")).toBe(true));
  it("blocks known patient names", () =>
    expect(disclosureViolation("Hello Synthetic Patient", "log", ["Synthetic Patient"])).toBe(
      true,
    ));
  it("blocks JSON PHI fields", () =>
    expect(disclosureViolation('{"DOB":"01/02/1980"}', "ai")).toBe(true));
  it("allows links-only notifications", () =>
    expect(
      disclosureViolation(
        'Your report is ready. <a href="https://example.com/app">Open report</a>',
        "email",
      ),
    ).toBe(false));
});
