import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BAA_20261110_SECTIONS,
  BAA_20261110_SIGNATURE_ROWS,
  BAA_20261110_TEXT,
  BAA_20261110_TEXT_SHA256,
} from "../src/data/baa/2026-11-10";

describe("approved BAA canonical integrity", () => {
  it("matches the pinned UTF-8 canonical fingerprint", () => {
    expect(BAA_20261110_TEXT_SHA256).toBe(
      "91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0",
    );
    expect(createHash("sha256").update(BAA_20261110_TEXT).digest("hex")).toBe(
      BAA_20261110_TEXT_SHA256,
    );
    expect(BAA_20261110_TEXT).toBe(
      readFileSync("docs/reviews/2026-11-11-baa/2026-11-10.canonical.txt", "utf8"),
    );
  });

  it("retains the source prose except the two approved bracket pairs", () => {
    const source = readFileSync("docs/reviews/2026-11-11-baa/2026-11-10.source-review.txt", "utf8");
    const prose = source
      .split("Business Associate                        Covered Entity")[0]
      ?.trim();
    expect(BAA_20261110_SECTIONS.map(([h, t]) => `${h}\n${t}`).join("\n")).toBe(
      prose
        ?.replace("[Five Thousand Dollars ($5,000)]", "Five Thousand Dollars ($5,000)")
        .replace(
          "[Twenty-Five Thousand Dollars\n($25,000)]",
          "Twenty-Five Thousand Dollars\n($25,000)",
        ),
    );
  });

  it("keeps the approved 5000-dollar liability floor without square brackets", () => {
    expect(BAA_20261110_TEXT).toContain("claim, or (b) Five Thousand Dollars ($5,000).");
    expect(BAA_20261110_TEXT).not.toContain("[Five Thousand");
  });

  it("keeps the approved 25000-dollar breach cap without square brackets", () => {
    expect(BAA_20261110_TEXT).toContain("capped at Twenty-Five Thousand Dollars\n($25,000)");
    expect(BAA_20261110_TEXT).not.toContain("[Twenty-Five Thousand");
  });

  it("preserves all nine signature cells and every source party/name", () => {
    expect(BAA_20261110_SIGNATURE_ROWS).toEqual([
      [
        "Entity",
        "Practice Revenue Management Inc. d/b/a UControl Billing",
        "{{client_entity_name}}",
      ],
      ["Address", "37 Grand Boulevard, Brentwood, NY 11717", "{{client_address}}"],
      ["Signature", "/s/ Touseef Riaz (electronic signature)", "{{client_signature}}"],
      ["Name", "Touseef Riaz", "{{signer_name}}"],
      ["Title", "Chief Executive Officer", "{{signer_title}}"],
      ["Email", "Touseef.r@ucontrolbilling.com", "{{signer_email}}"],
      ["Date", "November 10, 2026", "{{acceptance_datetime}}"],
      ["NPI / Tax ID (Client)", "—", "{{client_npi_tin}}"],
      ["IP address (Client)", "—", "{{acceptance_ip}}"],
    ]);
  });
});
