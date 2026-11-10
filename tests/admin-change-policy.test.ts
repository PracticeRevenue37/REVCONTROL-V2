import { describe, expect, it } from "vitest";
import { validateUploadOpening } from "../src/lib/admin-change-policy";

const ready = { enabled: true, reason: "Approved launch", baasSigned: true, legalApproved: true };
describe("real upload opening", () => {
  it("requires a written reason", () => {
    expect(validateUploadOpening({ ...ready, reason: " " })).toBe("Enter a written reason.");
  });
  it("requires signed BAAs", () => {
    expect(validateUploadOpening({ ...ready, baasSigned: false })).toBe(
      "Confirm that BAAs are signed.",
    );
  });
  it("requires legal approval", () => {
    expect(validateUploadOpening({ ...ready, legalApproved: false })).toBe(
      "Confirm that legal approval is complete.",
    );
  });
  it("allows opening with every confirmation", () => {
    expect(validateUploadOpening(ready)).toBeNull();
  });
  it("never blocks closing on readiness requirements", () => {
    expect(
      validateUploadOpening({
        enabled: false,
        reason: "",
        baasSigned: false,
        legalApproved: false,
      }),
    ).toBeNull();
  });
});
