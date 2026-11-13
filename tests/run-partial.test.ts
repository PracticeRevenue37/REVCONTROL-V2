import { describe, expect, it } from "vitest";
import { partialLabel } from "@/lib/run-partial";

const jobs = (done: number, failed: string[]) => [
  ...Array.from({ length: done }, (_, i) => ({ engine: `e${i}`, status: "done" })),
  ...failed.map((engine) => ({ engine, status: "failed" })),
];

describe("partialLabel", () => {
  it("names the failed check with finished count", () => {
    expect(partialLabel("failed", jobs(11, ["denials"]))).toBe(
      "Partial: 11 of 12 checks finished; Denials failed",
    );
  });
  it("lists several failed checks", () => {
    expect(partialLabel("failed", jobs(11, ["denials", "ncci"]))).toBe(
      "Partial: 11 of 13 checks finished; Denials, NCCI bundling edits failed",
    );
  });
  it("is absent when every check failed", () => {
    expect(partialLabel("failed", jobs(0, ["denials", "ncci"]))).toBeNull();
  });
  it("is absent when the run did not fail", () => {
    expect(partialLabel("complete", jobs(11, ["denials"]))).toBeNull();
  });
});
