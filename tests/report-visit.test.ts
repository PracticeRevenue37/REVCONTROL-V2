import { expect, it, vi } from "vitest";
import { reportVisit } from "@/lib/report-visit";

it("logs each displayed report version once per visit, even during overlapping renders", async () => {
  const write = vi.fn(async (reportId: string, visitId: string) => ({ reportId, visitId }));
  const view = reportVisit(write);
  await Promise.all([view("latest"), view("latest")]);
  await view("previous");
  await view("latest");
  expect(write.mock.calls.map(([id]) => id)).toEqual(["latest", "previous"]);
  expect(write.mock.calls[0]?.[1]).toBe(write.mock.calls[1]?.[1]);
  await reportVisit(write)("latest");
  expect(write).toHaveBeenCalledTimes(3);
  expect(write.mock.calls[2]?.[1]).not.toBe(write.mock.calls[0]?.[1]);
});

it("reuses the idempotency key when a failed logging request is retried", async () => {
  const write = vi.fn<(reportId: string, visitId: string) => Promise<void>>()
    .mockRejectedValueOnce(new Error("connection lost"))
    .mockResolvedValue(undefined);
  const view = reportVisit(write);
  await view("latest");
  await view("latest");
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls[0]).toEqual(write.mock.calls[1]);
});