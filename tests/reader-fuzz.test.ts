// File-reader fuzz tests: seeded random damage to valid synthetic files. Every reader must either return a
// result or throw a normal Error (for chart notes: one of our fixed reason codes). No hangs, no other crashes.
// Pure in-memory: no database, no network, no stored data. Seeded, so any failure reproduces exactly.
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
import { parse835, parse837P, parseCsv, x12Type } from "@/backend/fns/parse-file.server";
import { inspectChartNote, NOTE_REJECT_REASONS } from "@/lib/file-security";
import { inspectNotePdf } from "@/backend/fns/_shared/note-pdf.server";

vi.stubEnv("TIER2_TEST", "1");
const { extractNoteText } = await import("@/backend/fns/tier2.server");

const ROUNDS = 150;
function rng(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
}
function mutate(src: Uint8Array, r: () => number): Uint8Array {
  const b = Array.from(src);
  const ops = 1 + Math.floor(r() * 4);
  for (let i = 0; i < ops && b.length; i++) {
    const at = Math.floor(r() * b.length);
    switch (Math.floor(r() * 6)) {
      case 0:
        b[at] = Math.floor(r() * 256);
        break; // flip a byte
      case 1:
        b.length = at;
        break; // truncate
      case 2:
        b.splice(at, Math.floor(r() * 40));
        break; // delete a run
      case 3:
        b.splice(at, 0, ...b.slice(at, at + Math.floor(r() * 200)));
        break; // duplicate a run
      case 4:
        b.splice(
          at,
          0,
          ...strToU8(
            ["*", "~", ":", ",", '"', "\n", "\u0000", "%%EOF", "endstream"][Math.floor(r() * 9)],
          ),
        );
        break;
      case 5:
        b.splice(
          at,
          0,
          ...Array.from({ length: 1 + Math.floor(r() * 30) }, () => Math.floor(r() * 256)),
        );
        break;
    }
  }
  return Uint8Array.from(b);
}
const latin1 = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
const isKnownCode = (e: unknown) =>
  e instanceof Error && (e.message in NOTE_REJECT_REASONS || /^PDF_/.test(e.message));

const SEED_835 = readFileSync("tests/fixtures/fuzz/synthetic_835.txt");
const SEED_837 = strToU8(
  "ISA*00*          *00*          *ZZ*SUBMITTER      *ZZ*RECEIVER       *260101*1200*^*00501*000000001*0*T*:~GS*HC*S*R*20260101*1200*1*X*005010X222A1~ST*837*0001*005010X222A1~BHT*0019*00*1*20260101*1200*CH~NM1*85*2*SYNTHETIC CLINIC*****XX*1234567893~CLM*CLM900001*150***11:B:1*Y*A*Y*Y~DTP*434*RD8*20260101-20260101~HI*ABK:H9010~NM1*82*1*TEST*DOC****XX*1234567893~LX*1~SV1*HC:92557*150*UN*1***1~DTP*472*D8*20260101~SE*12*0001~GE*1*1~IEA*1*000000001~",
);
const SEED_CSV = strToU8(
  "claim_number,dos,cpt,charge,paid\nCLM1,2026-01-01,92557,150.00,90.00\nCLM2,2026-01-02,92567,80.00,0\n",
);
const SEED_PDF = readFileSync("tests/fixtures/chart-notes/word_note.pdf");
const SEED_DOCX = zipSync({
  "[Content_Types].xml": strToU8("<Types/>"),
  "word/document.xml": strToU8(
    "<w:document><w:body><w:p><w:r><w:t>SYNTHETIC TEST DATA hearing loss 92557 audiometry performed today</w:t></w:r></w:p></w:body></w:document>",
  ),
});

describe("reader fuzz (seeded)", () => {
  it("835 reader never crashes on damaged input", () => {
    const r = rng(835);
    for (let i = 0; i < ROUNDS; i++) {
      const t = latin1(mutate(SEED_835, r));
      try {
        x12Type(t);
        expect(Array.isArray(parse835(t))).toBe(true);
      } catch (e) {
        expect(e).toBeInstanceOf(Error);
      }
    }
  });
  it("837P reader never crashes on damaged input", () => {
    const r = rng(837);
    for (let i = 0; i < ROUNDS; i++) {
      const t = latin1(mutate(SEED_837, r));
      try {
        x12Type(t);
        expect(Array.isArray(parse837P(t))).toBe(true);
      } catch (e) {
        expect(e).toBeInstanceOf(Error);
      }
    }
  });
  it("CSV reader never crashes on damaged input", () => {
    const r = rng(1);
    for (let i = 0; i < ROUNDS; i++) {
      const t = latin1(mutate(SEED_CSV, r));
      try {
        expect(Array.isArray(parseCsv(t))).toBe(true);
      } catch (e) {
        expect(e).toBeInstanceOf(Error);
      }
    }
  });
  it("chart-note PDF check only accepts or refuses with a fixed reason", async () => {
    const r = rng(2);
    for (let i = 0; i < 60; i++) {
      try {
        const res = await inspectNotePdf(mutate(SEED_PDF, r));
        expect(["PDF", "SCANNED"]).toContain(res.kind);
      } catch (e) {
        expect(isKnownCode(e), String((e as Error)?.message)).toBe(true);
      }
    }
  }, 60_000);
  it("chart-note DOCX check only accepts or refuses with a fixed reason", async () => {
    const r = rng(3);
    for (let i = 0; i < ROUNDS; i++) {
      const b = mutate(SEED_DOCX, r);
      let kind;
      try {
        kind = await inspectChartNote("note.docx", b);
      } catch (e) {
        expect(isKnownCode(e), String((e as Error)?.message)).toBe(true);
        continue;
      }
      if (kind === "DOCX")
        await expect(extractNoteText("note.docx", b).then((s) => typeof s)).resolves.toBe("string");
    }
  });
});
