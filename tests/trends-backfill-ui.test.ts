import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const trends = readFileSync("src/components/monitoring/Trends.tsx", "utf8");

describe("Trends shows audit-backfilled history", () => {
  it("reads the row source and labels backfilled months", () => {
    expect(trends).toContain('.select("month,metric,payer_id,value,volume,source,payers(name,standard_name)")');
    expect(trends).toContain('r.source === "audit_backfill"');
    expect(trends).toContain("Earlier months come from your published audit.");
  });
});
