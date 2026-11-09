// Guards the patched Excel and PDF readers used by upload parsing and chart notes.
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { extractText, getDocumentProxy } from "unpdf";
import pkg from "../package.json";

describe("patched file readers", () => {
  it("uses the exact SheetJS CDN release 0.20.3", () => {
    expect(pkg.dependencies.xlsx).toBe("https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz");
    expect(XLSX.version).toBe("0.20.3");
  });

  it("reads spreadsheet rows as text, keeping formulas-looking values as text", () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["CPT", "Charge"],
      ["99214", 145.5],
      ["=1+1", -20],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "S");
    const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const read = XLSX.read(new Uint8Array(bytes), { type: "array", cellDates: true });
    const rows = XLSX.utils.sheet_to_json(read.Sheets[read.SheetNames[0]], {
      header: 1,
      raw: false,
      defval: "",
    });
    expect(rows).toEqual([
      ["CPT", "Charge"],
      ["99214", "145.5"],
      ["=1+1", "-20"],
    ]);
  });

  it("extracts every page of a chart-note PDF", async () => {
    const d = await PDFDocument.create();
    const f = await d.embedFont(StandardFonts.Helvetica);
    for (const t of ["Page one 99214", "Page two 11401"])
      d.addPage().drawText(t, { x: 50, y: 700, size: 12, font: f });
    const pdf = await getDocumentProxy(await d.save());
    const { text, totalPages } = await extractText(pdf, { mergePages: true });
    expect(totalPages).toBe(2);
    expect(text).toContain("Page one 99214");
    expect(text).toContain("Page two 11401");
  });
});
