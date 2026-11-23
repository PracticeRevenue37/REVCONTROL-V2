import { expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { extractText } from "unpdf";
import { renderReportPdf } from "@/backend/fns/report-pdf-renderer.server";
import type { RcmAuditReport } from "@/data/demoHearingReport";
const report: RcmAuditReport = {
  template: "rcm_ar_audit",
  practiceName: "Synthetic Practice",
  practiceShort: "SP",
  brandName: "REVLENS",
  specialtyLine: "Dermatology",
  headerBrand: "REVLENS",
  tagline: "Audit",
  reportDate: "2026-11-13",
  footer: "Confidential",
  reportTitle: "Revenue Cycle & A/R Audit",
  banner: "",
  pdfName: "synthetic.pdf",
  pages: [
    {
      number: 1,
      nav: "Summary",
      eyebrow: "SYNTHETIC",
      title: "Summary § — –",
      blocks: [
        { kind: "stat", value: "$861.02" },
        { kind: "scoreRow", value: "Score", score: 7 },
        { kind: "columns", cells: ["Account / claim", "Expected allowed"] },
        { kind: "row", cells: ["SYNTHETIC-12345", "$100.00"] },
      ],
    },
  ],
};
it("renders Unicode and recorded figures without mutating source", async () => {
  const original = structuredClone(report);
  const bytes = await renderReportPdf(report);
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(1);
  expect(report).toEqual(original);
  expect(pdf.getTitle()).toBe("Synthetic Practice - RevControl Audit - 2026-11-13");
  const extracted = await extractText(bytes, { mergePages: true });
  expect(extracted.text).toContain("$861.02");
  expect(extracted.text).toContain("§");
  expect(extracted.text).toContain("—");
  expect(extracted.text).toContain("7 / 10");
  expect(extracted.text).toContain("1 / 1");
  expect(extracted.text).not.toContain("SYNTHETIC-12345");
});
it("continues long reports without dropping rows", async () => {
  const value = structuredClone(report);
  value.pages[0].blocks = Array.from({ length: 160 }, (_, i) => ({
    kind: "text",
    value: `Synthetic recorded row ${i} — §`,
  }));
  expect((await PDFDocument.load(await renderReportPdf(value))).getPageCount()).toBeGreaterThan(2);
});
it("refuses unsupported glyphs instead of changing wording", async () => {
  const value = structuredClone(report);
  value.pages[0].title = "Unsupported 🧬";
  await expect(renderReportPdf(value)).rejects.toThrow("REPORT_PDF_UNSUPPORTED_CHARACTER");
});
