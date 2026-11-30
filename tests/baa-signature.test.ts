import { describe, expect, it } from "vitest";
import {
  baaFirstMissingTarget,
  baaMissingMessage,
  formatLocationAddress,
  hasFirstAndLastName,
  normalizeBaaSignature,
  reflowBaaSection,
} from "../src/lib/baa-signature";
import { dateTimeWithZone, formatBaaDateTime, formatBaaSigningDate } from "../src/lib/format";
import { BAA_20261110_SECTIONS } from "../src/data/baa/2026-11-10";

describe("BAA electronic signature", () => {
  it("accepts the signer's full name without /s/ and stores standard /s/ form", () => {
    expect(normalizeBaaSignature("Synthetic Owner", "Synthetic Owner")).toBe("/s/ Synthetic Owner");
  });
  it("accepts a space after /s/ and keeps standard storage", () => {
    expect(normalizeBaaSignature("/s/ Synthetic Owner", "Synthetic Owner")).toBe(
      "/s/ Synthetic Owner",
    );
  });
  it("accepts no space after /s/ and adds the standard space", () => {
    expect(normalizeBaaSignature("/s/Synthetic Owner", "Synthetic Owner")).toBe(
      "/s/ Synthetic Owner",
    );
  });
  it("ignores case in the prefix and name while preserving the signer spelling", () => {
    expect(normalizeBaaSignature(" /S/sYnThEtIc OwNeR ", " Synthetic Owner ")).toBe(
      "/s/ Synthetic Owner",
    );
    expect(normalizeBaaSignature("synthetic   owner", "Synthetic Owner")).toBe(
      "/s/ Synthetic Owner",
    );
  });
  it("rejects a different, empty, or partial name", () => {
    for (const signature of [
      "/s/ Another Owner",
      "Another Owner",
      "/s/",
      "   ",
      "Synthetic",
      "/s/Synthetic Owner Jr",
    ])
      expect(normalizeBaaSignature(signature, "Synthetic Owner")).toBeNull();
    expect(normalizeBaaSignature("/s/Synthetic Owner", "")).toBeNull();
  });

  it("requires both a first and last name", () => {
    expect(hasFirstAndLastName("Abdul")).toBe(false);
    expect(hasFirstAndLastName("   Abdul   ")).toBe(false);
    expect(hasFirstAndLastName("Abdul .")).toBe(false);
    expect(hasFirstAndLastName("Abdul Samad")).toBe(true);
    expect(hasFirstAndLastName("Dr. Sarah Mitchell")).toBe(true);
  });

  it("lists only the actually missing fields, including Title and Signature", () => {
    const msg = baaMissingMessage({
      read: true,
      entity: "Summit Dermatology LLC",
      address: "100 Main St, Austin, TX 78701",
      npiTin: "1234567890",
      name: "Abdul Samad",
      title: "",
      signature: "",
      agree: true,
    });
    expect(msg).toBe("Enter Title and Signature");
    expect(msg).not.toContain("Practice legal name");
    expect(msg).not.toContain("Practice address");
  });

  it("prompts for first and last name when only a first name is pre-filled", () => {
    const msg = baaMissingMessage({
      read: true,
      entity: "Summit Dermatology LLC",
      address: "100 Main St, Austin, TX 78701",
      npiTin: "1234567890",
      name: "Abdul",
      title: "Manager",
      signature: "Abdul",
      agree: true,
    });
    expect(msg).toContain("your first and last name");
    expect(msg).toContain("Signature");
  });

  it("formats a primary location address on one line", () => {
    expect(
      formatLocationAddress({
        address1: "123 Main St",
        city: "Austin",
        state: "TX",
        zip: "78701",
      }),
    ).toBe("123 Main St, Austin, TX 78701");
  });

  it("unwraps PDF hard line breaks into wrapping paragraphs without breaking hyphens", () => {
    const sec2 = reflowBaaSection(BAA_20261110_SECTIONS[1]![1]);
    expect(sec2.every((p) => !p.includes("\n"))).toBe(true);
    expect(sec2.join(" ")).toContain("45 C.F.R. § 164.514(a)–(b)");
    const sec3 = reflowBaaSection(BAA_20261110_SECTIONS[2]![1]);
    expect(sec3.join(" ")).toContain("De-identified Data");
  });

  it("displays BAA timestamps with an explicit time zone label (practice zone or UTC)", () => {
    expect(dateTimeWithZone("2026-11-30T14:22:00Z", "America/New_York")).toMatch(/E[SD]T/);
    expect(dateTimeWithZone("2026-11-30T14:22:00Z", null)).toContain("UTC");
    expect(dateTimeWithZone("2026-11-30T14:22:00Z", "Invalid/Zone")).toContain("UTC");
    const ny = formatBaaDateTime("2026-11-30T14:22:00Z", "America/New_York");
    expect(ny).toMatch(/^November 30, 2026, 9:22 AM E[SD]T$/);
    expect(ny).not.toMatch(/[\u202f\u00a0]/);
    expect(formatBaaDateTime("2026-11-30T14:22:00Z", null)).toBe("November 30, 2026, 2:22 PM UTC");
  });

  it("shows today's date before signing and the actual signed date and time afterward", () => {
    const now = new Date("2026-12-01T01:30:00Z");
    expect(formatBaaSigningDate(null, "America/New_York", now)).toBe("November 30, 2026");
    expect(formatBaaSigningDate(undefined, "UTC", now)).toBe("December 1, 2026");
    expect(formatBaaSigningDate("2026-11-30T14:22:00Z", "America/New_York", now)).toBe(
      "November 30, 2026, 9:22 AM EST",
    );
  });

  it("targets the first blocking BAA requirement when I Agree is disabled", () => {
    const base = {
      read: true,
      entity: "Summit Dermatology LLC",
      address: "100 Main St, Austin, TX 78701",
      npiTin: "1234567890",
      name: "Abdul Samad",
      title: "Practice Manager",
      signature: "Abdul Samad",
      agree: true,
    };
    expect(baaFirstMissingTarget(base)).toBeUndefined();
    expect(baaFirstMissingTarget({ ...base, read: false, signature: "" })).toBe(
      "baa-agreement-scroll",
    );
    expect(baaFirstMissingTarget({ ...base, signature: "Abdul" })).toBe("baa-signature");
    expect(baaFirstMissingTarget({ ...base, agree: false })).toBe("baa-agree-checkbox");
  });
});
