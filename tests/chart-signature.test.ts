import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { providerSignatureFound } from "../src/lib/chart-signature";

const note = (last: string) => `Chief complaint: rash.\nAssessment: dermatitis.\nPlan: topical cream.\n${last}`;

describe("Tier 2 provider signature rule", () => {
  it.each([
    "Electronically signed: Dr Alice Smith | 2025-10-09 17:00",
    "Electronically signed by Samuel Fauxley, MD on 03/09/2026 4:12 PM",
    "Signed by: Samuel Fauxley MD",
    "Signature: S. Fauxley, MD   Date: 03/09/2026",
    "/s/ Samuel Fauxley MD",
    "Authenticated by Nora Testvale PA-C 05/22/2026",
    "I attest that I personally performed the services documented above.",
    "Provider signature: Priya Testani MD",
    "Electronically signed by:\nPriya Testani, MD\n08/12/2026",
  ])("counts a provider signature or attestation: %s", (line) => {
    expect(providerSignatureFound(note(line))).toBe(true);
  });

  // Rule from the request: patient or consent signatures and blank signature lines never count.
  it.each([
    "",
    "Consent signed by patient.",
    "Consent form signed: 03/09/2026",
    "Patient signature: Jane Roe 03/09/2026",
    "Signed by patient 03/09/2026",
    "Guardian signature: Mary Roe",
    "Signature:",
    "Signature: ____________________",
    "Signature: __________ Date: __________",
    "Provider signature: [blank]. Authentication timestamp: [blank].",
    "Signed by: [NAME]",
    "Note not signed.",
    "Status: unsigned draft",
    "Pending provider signature",
    "Electronically signed by:\nDate:",
  ])("does not count: %s", (line) => {
    expect(providerSignatureFound(note(line))).toBe(false);
  });

  it("a consent sentence does not hide a provider signature later in the note", () => {
    expect(
      providerSignatureFound("Consent signed by patient. Procedure tolerated well. Electronically signed by Dr Bob Lee 2026-01-30 17:00."),
    ).toBe(true);
    expect(providerSignatureFound(note("Consent signed by patient.\nSigned by: Bob Lee MD"))).toBe(true);
  });

  it("finds exactly the one unsigned note in the synthetic Tier 2 fixture", () => {
    const { encounters } = JSON.parse(readFileSync("tests/fixtures/tier2_2e95da86_notes.json", "utf8")) as {
      encounters: { note: string }[];
    };
    const unsigned = encounters.filter((e) => !providerSignatureFound(e.note));
    expect(encounters).toHaveLength(20);
    expect(unsigned).toHaveLength(1);
    expect(unsigned[0]?.note).toContain("Provider signature: [blank]");
  });
});
