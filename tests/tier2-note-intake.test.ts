import { describe, expect, it, vi } from "vitest";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { readFileSync } from "node:fs";
import { inspectChartNote, NOTE_REJECT_REASONS } from "@/lib/file-security";
import { readUploadArchive } from "@/lib/upload-archive";
import { inspectNotePdf } from "@/backend/fns/_shared/note-pdf.server";

vi.stubEnv("TIER2_TEST", "1");
const { matchFile, extractNoteText } = await import("@/backend/fns/tier2.server");

const NOTE =
  "SYNTHETIC TEST DATA - NOT A REAL PATIENT\nChief complaint: hearing loss, both ears. Audiometry performed 92557.\n";
const docx = (extra: Record<string, Uint8Array> = {}) =>
  zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "word/document.xml": strToU8(
      `<w:document><w:body><w:p><w:r><w:t>${NOTE.replace(/\n/g, " ")}</w:t></w:r></w:p></w:body></w:document>`,
    ),
    ...extra,
  });
const pdf = () =>
  strToU8(
    `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 120>>stream\nBT /F1 12 Tf 72 720 Td (SYNTHETIC TEST DATA NOT A REAL PATIENT hearing loss audiometry 92557 performed today) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`,
  );

// The practice uploads one ZIP; the browser unzips it and each entry is checked on the server.
const pack = unzipSync(
  zipSync({
    "notes/ACCT100575_2025-10-09_CLM500003.txt": strToU8(NOTE),
    "ACCT100575_2025-10-09_CLM500131.docx": docx(),
    "ACCT100576_2025-10-10.pdf": pdf(),
  }),
);

describe("Tier 2 chart notes inside a ZIP", () => {
  it("bounded ZIP intake preserves TXT and DOCX bytes for the note inspector", async () => {
    const members = readUploadArchive(
      zipSync({ "CLM500003.txt": strToU8(NOTE), "CLM500131.docx": docx() }),
    );
    const kinds = [];
    for (const member of members)
      if (member.read) kinds.push(await inspectChartNote(member.name, member.read()));
    expect(kinds).toEqual(["TXT", "DOCX"]);
    expect(() => readUploadArchive(zipSync({ "../CLM500003.txt": strToU8(NOTE) }))).toThrow(
      "ZIP_PATH_REJECTED",
    );
  });
  it("accepts TXT and extracts its text", async () => {
    const b = pack["notes/ACCT100575_2025-10-09_CLM500003.txt"];
    expect(await inspectChartNote("ACCT100575_2025-10-09_CLM500003.txt", b)).toBe("TXT");
    expect(await extractNoteText("x.txt", b)).toContain("Audiometry performed 92557");
    expect(await extractNoteText("x.txt", strToU8(`\uFEFF${NOTE}`))).toBe(NOTE);
  });
  it("accepts DOCX and extracts its text", async () => {
    const b = pack["ACCT100575_2025-10-09_CLM500131.docx"];
    expect(await inspectChartNote("ACCT100575_2025-10-09_CLM500131.docx", b)).toBe("DOCX");
    expect(await extractNoteText("x.docx", b)).toContain("Audiometry performed 92557");
  });
  it("accepts a text PDF from inside the ZIP", async () => {
    expect((await inspectNotePdf(pack["ACCT100576_2025-10-10.pdf"])).kind).toBe("PDF");
  });
  it("still rejects dangerous files with a specific reason", async () => {
    await expect(
      inspectChartNote("a.docx", docx({ "word/vbaProject.bin": new Uint8Array([1]) })),
    ).rejects.toThrow("DOCX_ACTIVE_REJECTED");
    await expect(inspectChartNote("a.txt", strToU8("MZ\x90\x00 program"))).rejects.toThrow(
      "ACTIVE_CONTENT_REJECTED",
    );
    await expect(
      inspectChartNote("a.txt", strToU8("<script>alert(1)</script> note text")),
    ).rejects.toThrow("ACTIVE_CONTENT_REJECTED");
    await expect(inspectChartNote("a.txt", new Uint8Array([0x6e, 0x00, 0x6f]))).rejects.toThrow(
      "TEXT_CONTENT_REJECTED",
    );
    await expect(inspectChartNote("a.txt", docx())).rejects.toThrow("ACTIVE_CONTENT_REJECTED");
  });
  it("has a plain-language reason for every code", () => {
    for (const c of [
      "DOCX_ACTIVE_REJECTED",
      "TEXT_CONTENT_REJECTED",
      "PDF_CONTENT_REJECTED",
      "NO_TEXT",
    ])
      expect(NOTE_REJECT_REASONS[c]).toBeTruthy();
  });
});

describe("matching notes to visits", () => {
  const sample = [
    { encounter_id: "e1", account: "ACCT100575", dos: "2025-10-09", claim_number: "CLM500003" },
    { encounter_id: "e2", account: "ACCT100575", dos: "2025-10-09", claim_number: "CLM500131" },
    { encounter_id: "e3", account: "ACCT100576", dos: "2025-10-10", claim_number: "CLM500004" },
  ];
  it("uses the claim number in the file name when two visits share account and date", () => {
    expect(matchFile("ACCT100575_2025-10-09_CLM500003.txt", sample).hit?.encounter_id).toBe("e1");
    expect(matchFile("ACCT100575_2025-10-09_CLM500131.docx", sample).hit?.encounter_id).toBe("e2");
  });
  it("does not guess when account and date match two visits and no claim number is given", () => {
    expect(matchFile("ACCT100575_2025-10-09.txt", sample)).toEqual({ hit: null, ambiguous: true });
  });
  it("still matches by account and date when only one visit fits", () => {
    expect(matchFile("ACCT100576_20251010.pdf", sample).hit?.encounter_id).toBe("e3");
  });
  it("does not match a claim number that is only a prefix of another", () => {
    expect(matchFile("CLM5000031.txt", sample).hit).toBeNull();
  });
});

// Fixtures in tests/fixtures/chart-notes are synthetic: a Word export, a scanned page, one 2e95da86 note and harmful samples.
const fx = (f: string) => new Uint8Array(readFileSync(`tests/fixtures/chart-notes/${f}`));
describe("compressed chart-note PDFs", () => {
  it.each([
    ["word_note.pdf", "PDF"],
    ["ACCT100575_2025-10-09_CLM500131.pdf", "PDF"],
    ["scanned.pdf", "SCANNED"],
  ])("accepts %s as %s", async (f, kind) => {
    expect((await inspectNotePdf(fx(f))).kind).toBe(kind);
  });
  it.each([
    ["mal_js.pdf", "PDF_ACTIVE_REJECTED"],
    ["mal_launch.pdf", "PDF_ACTIVE_REJECTED"],
    ["mal_embedded.pdf", "PDF_ACTIVE_REJECTED"],
    ["mal_hidden_objstm.pdf", "PDF_ACTIVE_REJECTED"],
    ["mal_xfa.pdf", "PDF_ACTIVE_REJECTED"],
    ["encrypted.pdf", "PDF_ENCRYPTED"],
    ["damaged.pdf", "PDF_DAMAGED"],
  ])("refuses %s with %s", async (f, code) => {
    await expect(inspectNotePdf(fx(f))).rejects.toThrow(code);
  });
});
