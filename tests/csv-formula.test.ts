import { describe, it, expect } from "vitest";
import { csvCell } from "../src/lib/csv";

describe("CSV formula neutralization", () => {
  it("prefixes formula-leading text", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@SUM")).toBe("'@SUM");
  });
  it("keeps real negative numbers", () => {
    expect(csvCell(-42)).toBe("-42");
  });
});
