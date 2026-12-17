import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Read-only "View letter" must show the merged letter (same steps as the PDF download), never the raw template.
const server = readFileSync("src/backend/fns/appeals.server.ts", "utf8");
const panel = readFileSync("src/components/appeals/PracticeLetters.tsx", "utf8");

describe("appeal letter read-only view", () => {
  it("merges the saved letter for non-draft letters with the same steps as the download", () => {
    const block = server.slice(server.indexOf('if (body?.action === "get_letter")'), server.indexOf('if (body?.action === "download")') > 0 ? server.indexOf('if (body?.action === "download")') : undefined);
    expect(block).toContain("if (!editable)");
    expect(block).toContain("deadlineSafeLetter(documentReferenceSafeLetter(full.letter_text), full.appeal_deadline)");
    expect(block).toContain("fillLetter(safeText, full)");
    expect(block).toContain("verifyLetter(safeText, filled, full)");
    expect(block).toContain("letter_unavailable: letterUnavailable");
  });

  it("asks for step-up before a non-draft view, like the download, and says so when it is missing", () => {
    const api = readFileSync("src/lib/api.ts", "utf8");
    expect(api).toContain('["download", "readiness", "get_letter"].includes(String(body?.action))');
    const block = server.slice(server.indexOf('if (!editable) {'), server.indexOf('if (!editable) {') + 700);
    expect(block.indexOf('auth.db.rpc("security_require_step_up")')).toBeLessThan(block.indexOf("source(auth, id, true)"));
    expect(block).toContain('"Please verify your identity again."');
  });

  it("keeps drafts editable with their template text and blocks a view when the merge fails", () => {
    expect(server).toContain('const editable = d.status === "draft" || d.status === "not_started";');
    expect(panel).toContain("res.letter_unavailable");
    expect(panel).toContain("readOnly={!editor.editable}");
  });
});
