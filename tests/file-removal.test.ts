import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { RECEIPT_STORAGE_TEXT, SHARED_DATA_MESSAGE, noteProblem, receiptLines, storageRetryMinutes } from "@/lib/file-removal";

const sql = readFileSync("docs/proposed-migrations/0133_admin_file_removal.sql", "utf8");

describe("admin file removal rules", () => {
  it("blocks shared data with the exact approved message, in UI and database", () => {
    expect(SHARED_DATA_MESSAGE).toBe("This file shares data with other files. Removal needs engineering review.");
    expect(sql).toContain(`'${SHARED_DATA_MESSAGE}'`);
  });
  it("requires a note for Other and rejects patient-like notes", () => {
    expect(noteProblem("other", "")).toBe('Add a short note for "Other".');
    expect(noteProblem("duplicate", "")).toBeNull();
    expect(noteProblem("other", "Uploaded by mistake")).toBeNull();
    expect(noteProblem("other", "MRN 1234567")).not.toBeNull();
    expect(noteProblem("other", "a@b.com")).not.toBeNull();
    expect(noteProblem("other", "x".repeat(201))).not.toBeNull();
  });
  it("backs off storage cleanup retries up to one hour", () => {
    expect([0, 1, 3, 6, 9].map(storageRetryMinutes)).toEqual([1, 2, 8, 60, 60]);
  });
  it("receipt carries counts, dates and the provider-backup sentence only", () => {
    const lines = receiptLines({ receipt_id: "r1", removed_at: "2026-11-09T10:00:00Z", completed_at: "2026-11-09T10:05:00Z", counts: { claim_lines: 12, findings: 3 } });
    expect(lines).toContain("Claim lines: 12");
    expect(lines).toContain("Findings: 3");
    expect(lines).toContain("Recovery items: 0");
    expect(lines.at(-1)).toBe("Removed from REVLENS application storage and database. Provider backups expire under the provider's retention schedule.");
    expect(lines.join(" ")).not.toMatch(/\.(csv|txt|pdf|zip|835)/i);
    expect(RECEIPT_STORAGE_TEXT).toBe(lines.at(-1));
  });
  it("switch defaults off and worker functions are service-only", () => {
    expect(sql).toContain("('admin_file_removal', false, 0)");
    expect(sql).toMatch(/revoke all on function public\.file_removal_execute\(uuid\) from public, anon, authenticated/);
    expect(sql).toMatch(/revoke all on function public\._file_removal_inspect\(uuid\) from public, anon, authenticated/);
    expect(sql).not.toMatch(/function public\.delete_file/);
  });
});
