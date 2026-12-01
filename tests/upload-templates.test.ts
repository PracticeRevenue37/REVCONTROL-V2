import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  TEMPLATES, detectSpreadsheetType, mapColumns, parseCsv, readSpreadsheet,
} from "@/backend/fns/parse-file.server";
import {
  EXAMPLE_ROW_MARKER, UPLOAD_TEMPLATES, instructionRows, isExampleRow, templateRows,
} from "@/lib/upload-templates";
import { templateCsv, templateXlsx } from "@/lib/upload-template-files";

// Filling a template = keeping the header and the example values without the marker.
const filled = (rows: string[][]) =>
  rows.map((r, i) => (i === 0 ? r : [r[0]!.replace(`${EXAMPLE_ROW_MARKER}: `, ""), ...r.slice(1)]));

describe("upload templates", () => {
  for (const t of UPLOAD_TEMPLATES) {
    it(`${t.label}: every column maps to a real parser field`, () => {
      for (const col of t.columns) if (col.field) expect(TEMPLATES[t.type]!.fields[col.field]).toBeDefined();
      for (const f of TEMPLATES[t.type]!.required)
        if (!(t.type === "staff_roster" && f === "full_name"))
          expect(t.columns.some((c) => c.field === f)).toBe(true);
    });

    it(`${t.label}: CSV download, filled, auto-detects with nothing missing`, () => {
      const rows = filled(parseCsv(templateCsv(t)));
      expect(detectSpreadsheetType(rows)).toBe(t.type);
      const m = mapColumns(rows, t.type);
      expect(m.missing).toEqual([]);
      expect(m.headerIndex).toBe(0);
    });

    it(`${t.label}: Excel download, filled, auto-detects and has Instructions`, () => {
      const wb = XLSX.read(templateXlsx(t), { type: "array" });
      expect(wb.SheetNames).toEqual(["Template", "Instructions"]);
      const instr = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Instructions!, { header: 1 }).flat().join(" ");
      expect(instr).toContain("YYYY-MM-DD");
      expect(instr).toContain(t.privacyNote);
      const rows = filled(readSpreadsheet(new Uint8Array(templateXlsx(t)), "t.xlsx"));
      expect(detectSpreadsheetType(rows)).toBe(t.type);
      expect(mapColumns(rows, t.type).missing).toEqual([]);
    });

    it(`${t.label}: unedited example rows are skipped`, () => {
      const rows = templateRows(t);
      expect(rows.slice(1).every(isExampleRow)).toBe(true);
      expect(rows.filter((r) => !isExampleRow(r))).toHaveLength(1);
      expect(detectSpreadsheetType(rows)).toBe(t.type);
    });
  }

  it("privacy wording: staff roster keeps optional dob and says no patient details", () => {
    const roster = UPLOAD_TEMPLATES.find((t) => t.type === "staff_roster")!;
    expect(roster.columns.find((c) => c.header === "dob")?.required).toBe(false);
    expect(instructionRows(roster).flat()).toContain("Do not add patient details.");
    for (const t of UPLOAD_TEMPLATES.filter((x) => x !== roster))
      expect(instructionRows(t).flat()).toContain("Do not add patient names, DOB or member IDs.");
  });
});
