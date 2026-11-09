import { describe, expect, it } from "vitest";
import { disclosureViolation } from "../src/backend/fns/_shared/disclosure.server";
describe("outbound disclosure rules", () => {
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
