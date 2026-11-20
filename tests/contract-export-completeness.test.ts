import { expect, it } from "vitest";
import { contractExportComplete } from "@/backend/fns/contracts.server";
import type { ContractDashboard } from "@/lib/contracts/schema";
const dashboard = (rows: number, total: number): ContractDashboard => ({
  contracts: [], benchmark: 120, run_id: "synthetic", total_variance: total,
  unavailable_lines: 0,
  lines: Array.from({ length: rows }, () => ({ claim_ref: "masked", payer: "Synthetic", cpt: "99213", dos: "2026-10-01", expected: 100, allowed: 99, variance: 1, flagged: true, trace: { status: "ok", steps: [] } })),
  by_month: [{ month: "2026-10", payer: "Synthetic", cpt: "99213", lines: total, variance: total }],
});
it("refuses the capped 500-row detail when 501 flagged calculations exist", () => {
  expect(contractExportComplete(dashboard(500, 501))).toBe(false);
});
it("permits complete 500-row and empty exports", () => {
  expect(contractExportComplete(dashboard(500, 500))).toBe(true);
  expect(contractExportComplete(dashboard(0, 0))).toBe(true);
});