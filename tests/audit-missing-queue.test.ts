import { describe, expect, it, vi } from "vitest";
vi.stubEnv("DAILY_JOBS_TEST", "1");
import { resumeRuns } from "@/backend/fns/daily-jobs.server";

describe("stuck-audit normal queue recovery", () => {
  it("recovers missing entries and wakes the normal worker", async () => {
    const rpc = vi.fn(async () => ({ data: 1, error: null }));
    const q: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in"]) q[method] = () => q;
    q.then = (resolve: (v: unknown) => void) => resolve({ data: [] });
    await resumeRuns({ rpc, from: () => q } as never);
    expect(rpc.mock.calls.map((c) => c[0])).toEqual([
      "audit_recover_missing_queue",
      "audit_wake_worker",
    ]);
  });
  it("fails visibly when queue recovery fails", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: "42501" } }));
    await expect(resumeRuns({ rpc } as never)).rejects.toThrow("QUEUE_RECOVERY_FAILED");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
