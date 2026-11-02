import { describe, expect, it } from "vitest";
import { checkOverdue } from "@/lib/run-progress";

const now = Date.parse("2026-11-02T12:00:00Z");
const ago = (min: number) => new Date(now - min * 60_000).toISOString();

describe("audit progress time limit", () => {
  it("a check running longer than its limit is overdue", () => {
    expect(checkOverdue([{ status: "running", started_at: ago(7), attempts: 1 }], now)).toBe(true);
  });
  it("a check still within its limit is not overdue", () => {
    expect(checkOverdue([{ status: "running", started_at: ago(2), attempts: 1 }], now)).toBe(false);
  });
  it("a check being retried after a timeout is overdue", () => {
    expect(checkOverdue([{ status: "queued", started_at: null, attempts: 2 }], now)).toBe(true);
  });
  it("a failed check is overdue", () => {
    expect(checkOverdue([{ status: "failed", started_at: ago(10), attempts: 2 }], now)).toBe(true);
  });
});
