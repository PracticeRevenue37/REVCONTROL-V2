import { expect, it } from "vitest";
import { activeLedgerRows, NEXT_STATUS } from "@/lib/recovery/types";

it("excludes superseded assessments, preserving worked and not pursued rows in active exports", () => {
  const rows = [
    { id: "old", status: "superseded" as const, amount: 100 },
    { id: "worked", status: "in_progress" as const, amount: 200 },
    { id: "declined", status: "not_pursued" as const, amount: 300 },
    { id: "latest", status: "identified" as const, amount: 400 },
  ];
  expect(activeLedgerRows(rows).map((r) => r.id)).toEqual(["worked", "declined", "latest"]);
  expect(rows[0]?.amount).toBe(100);
});
it("superseded rows have no manual status transitions", () => {
  expect(NEXT_STATUS.superseded).toEqual([]);
});