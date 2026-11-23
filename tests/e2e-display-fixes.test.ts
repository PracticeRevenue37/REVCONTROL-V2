import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { usd, usdCents } from "@/lib/format";

describe("E2E display & currency formatting fixes", () => {
  it("formats thousands with $ and commas", () => {
    expect(usdCents(1250.5)).toBe("$1,250.50");
    expect(usdCents(1500)).toBe("$1,500.00");
    expect(usd(1000)).toBe("$1,000");
    expect(usd(0)).toBe("$0");
  });

  it("Contracts no longer renders raw unformatted .toFixed(2) currency amounts", () => {
    const src = readFileSync("src/components/contracts/Contracts.tsx", "utf8");
    expect(src).not.toMatch(/\$\$\{Number\([^)]+\)\.toFixed\(2\)\}/);
    expect(src).toContain("usdCents(data.total_variance)");
    expect(src).toContain("usdCents(m.variance)");
    expect(src).toContain("usdCents(l.variance)");
  });

  it("Organizations displays zero headline opportunity and fallbacks cleanly", () => {
    const src = readFileSync("src/pages/admin/Orgs.tsx", "utf8");
    expect(src).toContain("r.headline_usd != null");
    expect(src).toContain('r.specialty ?? "-"');
    expect(src).toContain('r.lead_status ?? "signed_up"');
  });

  it("ProviderDuplicates and RepeatAudits sanitize RPC errors via errorText", () => {
    const dup = readFileSync("src/pages/admin/ProviderDuplicates.tsx", "utf8");
    const rep = readFileSync("src/pages/admin/RepeatAudits.tsx", "utf8");
    expect(dup).toContain("errorText(e)");
    expect(dup).not.toContain("throw new Error(error.message)");
    expect(rep).toContain("errorText(e)");
    expect(rep).not.toContain("throw new Error(error.message)");
  });
});