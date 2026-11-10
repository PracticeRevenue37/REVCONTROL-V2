import { expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { vi } from "vitest";
import { looksLikePatientDetails } from "@/lib/phi-hint";
import { readUploadArchive } from "@/lib/upload-archive";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/security-client", () => ({ ensureStepUp: vi.fn(), securityRequest: vi.fn() }));

it("filename sanitization preserves punctuation, replacement and the 120-character bound", async () => {
  const { safeFileName } = await import("@/lib/api");
  for (let code = 0; code < 256; code++) {
    const name = `synthetic${String.fromCharCode(code)}.835`;
    expect(safeFileName(name)).toBe(name.replace(/[^\w.\u002d]+/g, "_").slice(-120));
  }
  expect(safeFileName(`${"a".repeat(130)}-b.835`)).toBe(`${"a".repeat(114)}-b.835`);
});

it("patient warning still detects colon, hyphen and unseparated synthetic names", () => {
  for (const separator of [":", "-", ""])
    expect(looksLikePatientDetails(`Patient${separator} Synthetic Person`)).toBe(true);
  expect(looksLikePatientDetails("Can you explain the report status?")).toBe(false);
});

it("ZIP path validation preserves all unsafe-path refusals and safe hyphens", () => {
  for (const name of ["/note.txt", "\\note.txt", "C:note.txt", "a\\note.txt", "a/../note.txt"])
    expect(() => readUploadArchive(zipSync({ [name]: strToU8("Synthetic") }))).toThrow(
      "ZIP_PATH_REJECTED",
    );
  expect(readUploadArchive(zipSync({ "safe-note.txt": strToU8("Synthetic") }))[0].name).toBe(
    "safe-note.txt",
  );
});
