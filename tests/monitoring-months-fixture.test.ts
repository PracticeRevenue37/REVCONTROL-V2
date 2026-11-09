import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as XLSX from "xlsx";

describe("two-month synthetic monitoring fixture (not SQL acceptance)", () => {
  it("contains 40 lines per month, 1 then 7 denials and six new CARC 197/CPT 99213 drivers", () => {
    const temp = mkdtempSync(join(tmpdir(), "revlens-monitoring-"));
    try {
      execFileSync("python3", ["tools/generate_synthetic_data.py", join(temp, "base")], {
        stdio: "ignore",
      });
      const original = readFileSync(join(temp, "base", "charge_detail.csv"), "utf8");
      execFileSync("python3", [
        "tools/generate_monitoring_months.py",
        join(temp, "base"),
        join(temp, "months"),
      ]);
      const rows = (month: string, name: string) => {
        const wb = XLSX.read(readFileSync(join(temp, "months", `${month}_${name}.csv`), "utf8"), {
          type: "string",
          raw: true,
        });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        if (!sheet) throw new Error("MISSING_SYNTHETIC_SHEET");
        return XLSX.utils.sheet_to_json<Record<string, string>>(sheet);
      };
      const august = rows("2026-08", "payment_detail");
      const september = rows("2026-09", "payment_detail");
      expect([august.length, september.length]).toEqual([40, 40]);
      const denied = (r: Record<string, string>) => r["Claim Status"] === "4";
      expect([august.filter(denied).length, september.filter(denied).length]).toEqual([1, 7]);
      expect([august, september].map((r) => (100 * r.filter(denied).length) / r.length)).toEqual([
        2.5, 17.5,
      ]);
      expect(september.filter((r) => denied(r) && r.CARC === "197").map((r) => r.CPT)).toEqual(
        Array(6).fill("99213"),
      );
      expect(august.filter((r) => r.CARC === "197")).toHaveLength(0);
      const keys = [...august, ...september].map((r) => `${r["Claim #"]}/${r["Line #"]}`);
      expect(new Set(keys).size).toBe(80);
      for (const month of ["2026-08", "2026-09"]) {
        const charges = rows(month, "charge_detail");
        expect(charges).toHaveLength(40);
        expect(charges.every((r) => r.DOS === `${month.slice(5)}/15/2026`)).toBe(true);
      }
      expect(readFileSync(join(temp, "base", "charge_detail.csv"), "utf8")).toBe(original);
      const expected = JSON.parse(readFileSync(join(temp, "months", "expected.json"), "utf8"));
      expect(expected.alert).toMatchObject({
        change_points: 15,
        rule: "target",
        severity: "high",
        driver: { cnt: 6, prev_cnt: 0 },
      });
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});
