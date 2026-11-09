import { describe, expect, it } from "vitest";
import {
  canCancelTier2,
  canReverseConfirmation,
  confirmMatchQuestion,
  exclusionListLabel,
} from "@/lib/exclusions";

describe("Confirm match are-you-sure step", () => {
  it("names the person and says OIG for the LEIE list", () => {
    expect(confirmMatchQuestion("Maria Gonzalez", "LEIE")).toBe(
      "Confirm that Maria Gonzalez is the person on the OIG exclusion list?",
    );
  });
  it("says SAM for the SAM list", () => {
    expect(exclusionListLabel("SAM")).toBe("SAM");
  });
});

describe("Reverse confirmed match", () => {
  it("is offered only on confirmed decisions", () => {
    expect(canReverseConfirmation("confirmed")).toBe(true);
    expect(canReverseConfirmation("cleared")).toBe(false);
    expect(canReverseConfirmation(null)).toBe(false);
  });
});

describe("Cancel chart-review request", () => {
  it("is offered only on Tier 2 requests waiting for notes", () => {
    expect(canCancelTier2({ tier: 2, status: "awaiting_notes" })).toBe(true);
    expect(canCancelTier2({ tier: 2, status: "complete" })).toBe(false);
    expect(canCancelTier2({ tier: 1, status: "awaiting_notes" })).toBe(false);
  });
});
