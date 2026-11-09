import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  new URL("../drizzle/migrations/0027_allow_quarantined_file_status.sql", import.meta.url),
  "utf8",
);
const statusList = sql.match(/CHECK\s*\(status IN\s*\(([^)]+)\)\)/i)?.[1] ?? "";
const statuses = [...statusList.matchAll(/'([^']+)'/g)].map((match) => match[1]);

describe("upload quarantine status constraint", () => {
  it("allows quarantined uploads alongside every existing processing status", () => {
    expect(statuses).toEqual([
      "uploaded",
      "quarantined",
      "parsing",
      "needs_mapping",
      "parsed",
      "failed",
    ]);
  });
  it("does not admit an arbitrary status", () => {
    expect(statuses.includes("unvalidated_ready")).toBe(false);
  });
});
