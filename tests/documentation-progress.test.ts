import { expect, it } from "vitest";
import { documentationProgress } from "@/lib/documentation-progress";
it("counts 13 usable and 5 failed attempts in a 20-visit sample", () => {
  const visits = [...Array(13).fill({ review_status: "ai_done" }), ...Array(5).fill({ review_status: "ai_failed" }), ...Array(2).fill({ review_status: "pending" })];
  expect(documentationProgress(visits)).toEqual({ total: 20, reviewed: 18, failed: 5, accepted: 13 });
});
it("uses the actual sample size rather than 20 or 12", () => {
  expect(documentationProgress([{ review_status: "qa_complete" }])).toEqual({ total: 1, reviewed: 1, failed: 0, accepted: 1 });
});