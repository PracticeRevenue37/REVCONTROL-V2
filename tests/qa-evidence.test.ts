import { describe, expect, it } from "vitest";
import { displayedEvidenceSpans } from "@/lib/qa-evidence";
import { noteSegments } from "@/lib/qa-quality";

describe("synthetic deidentified chart evidence mapping", () => {
  it("recomputes offsets after a variable-length redaction, never reuses AI offsets", () => {
    const source = "[NAME]\r\nPain improved.";
    const original = "Synthetic Person\r\nPain improved.";
    expect(
      displayedEvidenceSpans(source, original, [{ start: 8, end: 22, text: "Pain improved." }]),
    ).toEqual([{ start: 18, end: 32, text: "Pain improved." }]);
  });
  it("rejects evidence spanning a replacement", () => {
    expect(
      displayedEvidenceSpans("[NAME] has pain.", "Synthetic Person has pain.", [
        { start: 0, end: 16, text: "[NAME] has pain." },
      ]),
    ).toEqual([]);
  });
  it("rejects repeated text in the original note", () => {
    expect(
      displayedEvidenceSpans("Pain.", "Pain. Pain.", [{ start: 0, end: 5, text: "Pain." }]),
    ).toEqual([]);
  });
  it("rejects repeated text in the sent note even with valid offsets", () => {
    expect(
      displayedEvidenceSpans("Pain. Pain.", "Pain.", [{ start: 6, end: 11, text: "Pain." }]),
    ).toEqual([]);
  });
  it("rejects altered text, invalid offsets and absent evidence", () => {
    expect(
      displayedEvidenceSpans("Pain.", "Pain.", [
        { start: 0, end: 5, text: "pain." },
        { start: -1, end: 5, text: "Pain." },
      ]),
    ).toEqual([]);
    expect(
      displayedEvidenceSpans("Pain.", "Changed.", [{ start: 0, end: 5, text: "Pain." }]),
    ).toEqual([]);
    expect(displayedEvidenceSpans("Pain.", "Pain.", undefined)).toEqual([]);
  });
  it("preserves UTF-16 emoji and CRLF and every rendered highlight is an exact original slice", () => {
    const source = "[NAME]\r\n😀 Pain.";
    const original = "Synthetic Person\r\n😀 Pain.";
    const spans = displayedEvidenceSpans(source, original, [
      { start: 8, end: 16, text: "😀 Pain." },
    ]);
    expect(spans).toEqual([{ start: 18, end: 26, text: "😀 Pain." }]);
    const parts = noteSegments(original, spans);
    expect(parts.filter((part) => part.highlight).map((part) => part.text)).toEqual(["😀 Pain."]);
    expect(parts.map((part) => part.text).join("")).toBe(original);
  });
});
