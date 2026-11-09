import { demoHearingReport } from "@/data/demoHearingReport";

// Select the published fictional report's blocks; never create separate marketing metrics.
export const sampleHeroPreview = {
  practice: demoHearingReport.practiceName,
  author: demoHearingReport.headerBrand,
  label: demoHearingReport.banner,
  score: demoHearingReport.pages
    .flatMap((page) => page.blocks)
    .find((block) => block.kind === "score"),
  findings: demoHearingReport.pages
    .flatMap((page) => page.blocks)
    .filter((block) => block.kind === "finding")
    .slice(0, 3),
  ar:
    demoHearingReport.pages.flatMap((page) => page.blocks).find((block) => block.kind === "arBar")
      ?.items ?? [],
  arTotal: demoHearingReport.pages[0]?.blocks.find(
    (block) => block.detail === "Insurance A/R reviewed",
  )?.value,
};
