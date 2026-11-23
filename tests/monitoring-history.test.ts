import { describe, expect, it } from "vitest";
import { enoughHistory } from "@/lib/monitoring";

const row = (month: string, value: number | null = 4) => ({ month, value, metric: "denial_rate", payer_id: null });
describe("published monthly history readiness", () => {
  it("does not treat zero or one month as a six-month baseline", () => {
    expect(enoughHistory([])).toBe(false);
    expect(enoughHistory([row("2026-09-01")])).toBe(false);
  });
  it("accepts six distinct usable months, not duplicate rows", () => {
    expect(enoughHistory(Array.from({ length: 6 }, () => row("2026-09-01")))).toBe(false);
    expect(enoughHistory(Array.from({ length: 6 }, (_, i) => row(`2026-0${i + 1}-01`)))).toBe(true);
  });
  it("missing measurements cannot complete a baseline", () => {
    expect(enoughHistory(Array.from({ length: 6 }, (_, i) => row(`2026-0${i + 1}-01`, i === 0 ? null : 4)))).toBe(false);
  });
});