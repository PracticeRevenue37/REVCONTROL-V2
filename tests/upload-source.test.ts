import { describe, expect, it } from "vitest";
import { chooseUploadSource } from "@/lib/upload-source";

describe("Overlapping upload source selection", () => {
  for (const [x12, csv] of [
    ["835", "payment_detail"],
    ["837P", "charge_detail"],
  ]) {
    const edi = { id: "edi", original_name: "x12.txt", detected_type: x12 };
    const exportFile = { id: "csv", original_name: "export.csv", detected_type: csv };
    it(`${x12} wins when uploaded after CSV`, () =>
      expect(chooseUploadSource(edi, exportFile).id).toBe("edi"));
    it(`${x12} survives later CSV and replay`, () =>
      expect(chooseUploadSource(exportFile, edi).id).toBe("edi"));
    it(`${csv} non-overlapping records remain eligible`, () =>
      expect(chooseUploadSource(exportFile).id).toBe("csv"));
  }
});
