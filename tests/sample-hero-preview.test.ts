import { describe, expect, it } from "vitest";
import { demoHearingFacts, demoHearingReport } from "../src/data/demoHearingReport";
import { sampleHeroPreview } from "../src/lib/sample-hero-preview";

describe("homepage fictional report data", () => {
  it("uses the sample's score and first three findings without separate figures", () => {
    const blocks = demoHearingReport.pages.flatMap((page) => page.blocks);
    expect(sampleHeroPreview.score).toBe(blocks.find((block) => block.kind === "score"));
    expect(sampleHeroPreview.findings).toHaveLength(3);
    expect(sampleHeroPreview.findings).toEqual(
      blocks.filter((block) => block.kind === "finding").slice(0, 3),
    );
  });
  it("uses the same aging buckets and reconciled total as the sample", () => {
    expect(sampleHeroPreview.ar).toBe(
      demoHearingReport.pages.flatMap((page) => page.blocks).find((block) => block.kind === "arBar")
        ?.items,
    );
    expect(Number(sampleHeroPreview.arTotal?.replace(/[^0-9]/g, ""))).toBe(
      demoHearingFacts.totalAr,
    );
    expect(
      sampleHeroPreview.ar.reduce((total, bucket) => total + (bucket.value ?? 0), 0),
    ).toBeCloseTo(100, 0);
  });
});
