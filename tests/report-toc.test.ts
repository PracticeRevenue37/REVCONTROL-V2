import { describe, expect, it } from "vitest";
import { buildTocEntries, pickActiveTocSection } from "@/lib/report-toc";
import { demoHearingReport } from "@/data/demoHearingReport";

describe("report Contents scroll spy", () => {
  const { entries, pageToSection } = buildTocEntries(demoHearingReport.pages);

  it("builds unique Contents entries starting after the cover page and maps multi-page sections", () => {
    expect(entries.length).toBeGreaterThan(4);
    expect(entries[0]?.number).toBe(2);
    expect(pageToSection[1]).toBe(String(entries[0]?.number));
    const appendixPages = demoHearingReport.pages.filter((p) => p.nav === "Appendix");
    expect(appendixPages.length).toBeGreaterThan(1);
    const firstApx = String(appendixPages[0]!.number);
    for (const p of appendixPages) {
      expect(pageToSection[p.number]).toBe(firstApx);
    }
  });

  it("highlights the section currently at or above the activation line while scrolling", () => {
    const positions = [
      { number: 2, top: -900 },
      { number: 3, top: -100 },
      { number: 4, top: 120 },
      { number: 5, top: 900 },
    ];
    expect(pickActiveTocSection(positions, pageToSection, 140, false, "2")).toBe(pageToSection[4]);
  });

  it("falls back to the first section when above all content pages", () => {
    const positions = [
      { number: 2, top: 450 },
      { number: 3, top: 1600 },
    ];
    expect(pickActiveTocSection(positions, pageToSection, 140, false, "2")).toBe(pageToSection[2]);
  });

  it("highlights the final section when scrolled to the bottom of the report", () => {
    const lastPage = demoHearingReport.pages[demoHearingReport.pages.length - 1]!;
    const positions = [
      { number: 2, top: -2000 },
      { number: lastPage.number, top: 320 },
    ];
    expect(pickActiveTocSection(positions, pageToSection, 140, true, "2")).toBe(
      pageToSection[lastPage.number],
    );
  });
});