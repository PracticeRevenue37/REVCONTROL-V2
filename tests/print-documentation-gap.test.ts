import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findingHead, findingSeverityCell } from "../src/lib/report-to-rcm";

// The print copy shows a documentation gap as its at-risk amount, never as a severity (same rule as the web report).
const gap = {
  engine: "chart_review",
  direction: "compliance",
  severity: "high",
  dollar_impact: 294,
};

describe("print copy: documentation gaps", () => {
  it("the Detailed findings head shows the at-risk label, not High", () => {
    expect(findingHead(gap)).toBe("Documentation gap · $294 at risk if audited");
  });

  it("the compliance table Severity cell is not a severity for a documentation gap", () => {
    expect(findingSeverityCell(gap)).toBe("Documentation gap");
  });

  it("other findings keep their severity and amount", () => {
    expect(
      findingHead({
        engine: "denials",
        direction: "compliance",
        severity: "high",
        dollar_impact: 294,
      }),
    ).toBe("High · Estimate $294");
    expect(
      findingSeverityCell({ engine: "denials", direction: "compliance", severity: "high" }),
    ).toBe("High");
    expect(
      findingHead({
        engine: "chart_review",
        direction: "overcode",
        severity: "medium",
        dollar_impact: 0,
      }),
    ).toBe("Medium");
  });

  it("the Detailed findings line uses the shared head", () => {
    const src = readFileSync(join(__dirname, "../src/lib/report-to-rcm.ts"), "utf8");
    expect(src).toContain("detail: `**${findingHead(f)}** ·");
    expect(src).not.toContain("detail: `**${cap(f.severity)}**");
  });
});
