import { describe, it, expect } from "vitest";
import {
  verifiedSpans,
  noteSegments,
  canPromote,
  reasonRequired,
  activeSeconds,
} from "@/lib/qa-quality";
describe("exact chart evidence", () => {
  it("accepts only exact offsets and drops mismatches", () =>
    expect(
      verifiedSpans("Pain improved.", [
        { start: 0, end: 14, text: "Pain improved." },
        { start: 0, end: 4, text: "pain" },
        { start: -1, end: 2, text: "Pa" },
        { start: 0, end: 99, text: "Pain improved." },
      ]),
    ).toEqual([{ start: 0, end: 14, text: "Pain improved." }]));
  it("uses UTF-16 offsets for Unicode", () =>
    expect(verifiedSpans("😀 Pain.", [{ start: 3, end: 8, text: "Pain." }])).toHaveLength(1));
  it("does not duplicate overlapping highlights", () =>
    expect(
      noteSegments("Pain improved.", [
        { start: 0, end: 14, text: "Pain improved." },
        { start: 5, end: 13, text: "improved" },
      ]).filter((p) => p.highlight),
    ).toHaveLength(1));
});
it("reject requires a nonblank reason", () => {
  expect(reasonRequired("reject", "  ")).toBe(false);
  expect(reasonRequired("reject", "Evidence not present")).toBe(true);
});
it("E/M below 90 cannot promote", () => expect(canPromote(89, 100, 95, 100, 0)).toBe(false));
it("procedure below 95 cannot promote", () => expect(canPromote(90, 100, 94, 100, 0)).toBe(false));
it("exact thresholds pass", () => expect(canPromote(90, 100, 95, 100, 0)).toBe(true));
it("E/M 89.999% cannot round up to the 90% target", () =>
  expect(canPromote(89999, 100000, 95, 100, 0)).toBe(false));
it("procedure 94.999% cannot round up to the 95% target", () =>
  expect(canPromote(90, 100, 94999, 100000, 0)).toBe(false));
it("missing samples or failed cases cannot promote", () => {
  expect(canPromote(0, 0, 95, 100, 0)).toBe(false);
  expect(canPromote(90, 100, 95, 100, 1)).toBe(false);
});
it("excludes hidden-tab time", () => expect(activeSeconds(15000, false)).toBe(0));
it("records elapsed visible seconds", () => expect(activeSeconds(15000, true)).toBe(15));
