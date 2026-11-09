import { describe, expect, it } from "vitest";
import { demoHearingFacts, demoHearingReport } from "../src/data/demoHearingReport";

const reportText = JSON.stringify(demoHearingReport);
const retiredIdentifiers = [
  "Bayview Hearing Associates",
  "BVHA",
  "Clearwave Hearing",
  "Sandhu",
  "Lorenz",
  "Purcell",
  "Palmer",
  "Keane",
  "Jordan",
  "Quillfeather",
  "Brambleton",
  "Thistlewood",
  "Marigold",
  "Fernwhistle",
  "Larkspur",
  "Applewhite",
  "Copperfield",
  "Duskmoor",
  "Embervale",
  "Foxglove",
  "Glimmerton",
  "Hollowell",
  "Ivorydale",
  "Juniperly",
  "Kestrelton",
  "Lindenfall",
  "Moonbrook",
  "Nettlefield",
  "Oakhollow",
  "Pebblestone",
  "Quartzby",
  "Rosewater",
  "Silverbirch",
  "Tumbleweed",
  "Underhill",
  "Violetmere",
  "Willowmere",
  "Yarrowby",
  "Zephyrton",
  "Ashgrove",
  "Birchwick",
  "Cinderfell",
  "Driftwood",
  "Elderberry",
  "Frostvale",
  "Goldfinch",
  "Hazelwick",
  "Inkwell",
  "Jasperton",
  "Kettleby",
  "Lanternfield",
  "Meadowlark",
  "Northwind",
  "Orchardly",
  "Umberly",
  "(631) 652-3106",
  "37 Grand Blvd",
];

describe("fully synthetic hearing sample report", () => {
  it("uses 38 independent claim rows with bounded amounts and 2024–2026 dates", () => {
    expect(demoHearingFacts.claimCount).toBe(38);
    expect(demoHearingFacts.claimAmounts.every((amount) => amount >= 900 && amount <= 7500)).toBe(
      true,
    );
    expect(demoHearingFacts.claimDates.every((date) => /\/(2024|2025|2026)$/.test(date))).toBe(
      true,
    );
    expect(new Set(demoHearingFacts.claimNames).size).toBe(38);
  });

  it("reconciles every source total used in the report", () => {
    expect(demoHearingFacts.pendingTotal).toBe(demoHearingFacts.categoryTotal);
    expect(demoHearingFacts.paidNotPosted).toBe(demoHearingFacts.paidRowsTotal);
    expect(demoHearingFacts.totalAr).toBe(demoHearingFacts.payerTotal);
    expect(demoHearingFacts.totalAr).toBe(demoHearingFacts.bucketTotal);
    expect(demoHearingFacts.over90).toBeLessThan(demoHearingFacts.totalAr);
  });

  it("keeps the real FEP plan rule and contains no retired identifiers", () => {
    expect(demoHearingFacts.capRule).toBe(2500);
    expect(reportText).toContain("$2,500 per member every 5 years");
    for (const identifier of retiredIdentifiers) expect(reportText).not.toContain(identifier);
  });

  it("preserves the report structure and sample-only contact details", () => {
    expect(demoHearingReport.pages).toHaveLength(23);
    expect(demoHearingReport.practiceName).toBe("Harborlight Hearing Center, Springfield");
    expect(demoHearingReport.footer).toBe("Sample report · Fictional data · ucontrolbilling.com");
    expect(reportText).toContain("support@ucontrolbilling.com");
    expect(reportText).not.toMatch(/\(\d{3}\) \d{3}-\d{4}/);
    expect(reportText).not.toMatch(/\d+ [A-Z][a-z]+ (Street|St|Road|Rd|Boulevard|Blvd)/);
  });
});
