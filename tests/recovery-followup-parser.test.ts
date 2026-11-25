import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspectUpload } from "@/lib/file-security";
import { parse835 } from "@/backend/fns/parse-file.server";

describe("synthetic five-line follow-up 835 fixture (parser only)", () => {
  it("parses exactly the five intended denial payments with exact dollars, dates and EFT evidence", () => {
    const temp = mkdtempSync(join(tmpdir(), "revlens-recovery-"));
    try {
      execFileSync("python3", ["tools/generate_synthetic_data.py", join(temp, "base")], {
        stdio: "ignore",
      });
      execFileSync(
        "python3",
        ["tools/generate_recovery_followup.py", join(temp, "base"), join(temp, "followup")],
        { stdio: "ignore" },
      );
      const text = readFileSync(join(temp, "followup", "followup_835.txt"), "utf8");
      expect(inspectUpload(new TextEncoder().encode(text))).toBe("835");
      const rows = parse835(text);
      expect(parse835(`\uFEFF${text}`)).toEqual(rows);
      expect(rows).toHaveLength(5);
      expect(rows.map((r) => [r.claim_number, r.line_no, r.paid])).toEqual([
        ["CLM500014", 1, 242],
        ["CLM500024", 2, 74.8],
        ["CLM500032", 1, 140.8],
        ["CLM500033", 2, 115.5],
        ["CLM500082", 1, 74.8],
      ]);
      expect(Math.round(rows.reduce((sum, r) => sum + (r.paid ?? 0), 0) * 100)).toBe(64790);
      for (const row of rows) {
        expect(row.check_date).toBe("2026-10-15");
        expect(row.check_number).toBe("SYNTHETIC-RECOVERY-5");
        expect(row.patient_resp).toBe(0);
      }
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }, 20_000);
});
