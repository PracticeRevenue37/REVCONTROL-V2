import { describe, expect, it } from "vitest";
import {
  EMPTY_TEMPLATE_MESSAGE,
  FILES_PER_SECTION,
  collectDetectedProviders,
  fileBucket,
  isEmptyTemplateUpload,
  organizeUploadedFiles,
  zipMemberStatusBadge,
} from "@/lib/upload-files-view";
import { UPLOAD_TEMPLATES } from "@/lib/upload-templates";
import { templateCsv } from "@/lib/upload-template-files";
import { processFile } from "@/backend/fns/parse-file.server";
import type { FileRow } from "@/types";

function makeFile(overrides: Partial<FileRow> & { id: string }): FileRow {
  return {
    org_id: "org-1",
    original_name: `${overrides.id}.csv`,
    storage_path: `org-1/${overrides.id}.csv`,
    detected_type: "837P",
    status: "parsed",
    row_count: 10,
    error: null,
    created_at: "2026-12-01T10:00:00Z",
    parent_file_id: null,
    source: "upload",
    ...overrides,
  };
}

describe("Your files organization", () => {
  it("does not mistake excluded credit balances for an empty template", () => {
    const file = makeFile({ id: "credits", detected_type: "patient_ar", row_count: 0,
      error: { code: "PATIENT_AR_CREDITS_EXCLUDED", message: "5 credit balances excluded" } });
    expect(isEmptyTemplateUpload(file)).toBe(false);
    expect(fileBucket(file)).toBe("ready");
  });
  it("disabled supplemental uploads are not failed files", () => {
    const file = makeFile({ id: "disabled", detected_type: "rejection_report", status: "needs_mapping", row_count: 0,
      error: { code: "SUPPLEMENTAL_DISABLED", message: "Not used - feature not enabled" } });
    expect(fileBucket(file)).toBe("needs_attention");
    expect(isEmptyTemplateUpload(file)).toBe(false);
  });
  it("groups files by type with counts, shows failed and needs-attention first, and collapses ZIP members", () => {
    const rows: FileRow[] = [
      makeFile({ id: "p1", original_name: "ready.837", detected_type: "837P", status: "parsed", created_at: "2026-12-01T12:00:00Z" }),
      makeFile({ id: "p2", original_name: "failed.837", detected_type: "837P", status: "failed", created_at: "2026-12-01T08:00:00Z" }),
      makeFile({ id: "p3", original_name: "warn.837", detected_type: "837P", status: "parsed", error: { practice_mismatch: true }, created_at: "2026-12-01T09:00:00Z" }),
      makeFile({ id: "z1", original_name: "batch.zip", detected_type: "zip", status: "parsed", row_count: 0, created_at: "2026-12-01T07:00:00Z" }),
      makeFile({ id: "z1-a", original_name: "m1.835", detected_type: "835", status: "parsed", parent_file_id: "z1", error: { practice_mismatch: true } }),
      makeFile({ id: "z1-b", original_name: "m2.835", detected_type: "835", status: "failed", parent_file_id: "z1" }),
      makeFile({ id: "ar1", original_name: "aging.csv", detected_type: "ar_aging", status: "parsed" }),
      makeFile({ id: "d1", original_name: "denials.csv", detected_type: "denial_report", status: "needs_mapping" }),
      makeFile({ id: "fs1", original_name: "fees.xlsx", detected_type: "fee_schedule", status: "parsed" }),
      makeFile({ id: "st1", original_name: "staff.csv", detected_type: "staff_roster", status: "parsed" }),
    ];

    const { sections, practiceMismatchCount } = organizeUploadedFiles(rows);
    expect(practiceMismatchCount).toBe(2);
    expect(sections.map((s) => s.key)).toEqual([
      "837P",
      "835",
      "A/R aging",
      "Denials",
      "Fee schedule",
      "Other",
    ]);

    const claims = sections.find((s) => s.key === "837P")!;
    expect(claims.entries.map((e) => e.file.id)).toEqual(["p2", "p3", "p1"]);
    expect(claims.counts).toEqual({ ready: 1, needsAttention: 1, failed: 1, total: 3 });

    const remits = sections.find((s) => s.key === "835")!;
    expect(remits.entries).toHaveLength(1);
    expect(remits.entries[0]!.file.id).toBe("z1");
    expect(remits.entries[0]!.children.map((c) => c.file.id)).toEqual(["z1-b", "z1-a"]);
    expect(remits.counts).toEqual({ ready: 0, needsAttention: 1, failed: 1, total: 2 });
  });

  it("groups mixed ZIP members by their own type instead of Other and derives ZIP status from members", () => {
    const rows: FileRow[] = [
      makeFile({ id: "z-mix", original_name: "bundle.zip", detected_type: "zip", status: "parsed", row_count: 0 }),
      ...Array.from({ length: 11 }, (_, i) =>
        makeFile({
          id: `c-fail-${i}`,
          original_name: `claim_${i}.837`,
          detected_type: "837P",
          status: "failed",
          parent_file_id: "z-mix",
        }),
      ),
      makeFile({ id: "c-ok", original_name: "claim_ok.837", detected_type: "837P", status: "parsed", parent_file_id: "z-mix" }),
      makeFile({ id: "r-ok", original_name: "era.835", detected_type: "835", status: "parsed", parent_file_id: "z-mix" }),
      makeFile({ id: "ar-ok", original_name: "aging.csv", detected_type: "ar_aging", status: "parsed", parent_file_id: "z-mix" }),
      makeFile({ id: "den-ok", original_name: "denials.csv", detected_type: "denial_report", status: "parsed", parent_file_id: "z-mix" }),
    ];

    const { sections } = organizeUploadedFiles(rows);
    expect(sections.map((s) => s.key)).toEqual(["837P", "835", "A/R aging", "Denials"]);

    const claims = sections.find((s) => s.key === "837P")!;
    expect(claims.entries).toHaveLength(1);
    expect(claims.entries[0]!.childCounts).toEqual({ ready: 1, needsAttention: 0, failed: 11 });
    expect(zipMemberStatusBadge(claims.entries[0]!.childCounts)).toEqual({
      tone: "red",
      label: "11 failed",
    });

    const remits = sections.find((s) => s.key === "835")!;
    expect(remits.entries[0]!.childCounts).toEqual({ ready: 1, needsAttention: 0, failed: 0 });
    expect(zipMemberStatusBadge(remits.entries[0]!.childCounts)).toEqual({
      tone: "green",
      label: "1 ready",
    });
  });

  it("collects deduplicated unmatched providers across files with NPI validation", () => {
    const rows: FileRow[] = [
      makeFile({
        id: "f1",
        error: {
          unmatched_providers: [
            { npi: "1234567893", name: "Dr. Jane Test", rows: 12 },
            { npi: "1234567890", name: "Bad Check Digit", rows: 3 },
          ],
        },
      }),
      makeFile({
        id: "f2",
        error: {
          unmatched_providers: [{ npi: "1234567893", name: "Dr. Jane Test", rows: 8 }],
        },
      }),
    ];
    const detected = collectDetectedProviders(rows);
    expect(detected).toEqual([
      { npi: "1234567893", name: "Dr. Jane Test", rows: 20, fileIds: ["f1", "f2"], validNpi: true },
      { npi: "1234567890", name: "Bad Check Digit", rows: 3, fileIds: ["f1"], validNpi: false },
    ]);
  });

  it("marks zero-row spreadsheet templates as needs attention instead of Ready, while leaving ZIP parents alone", () => {
    const emptyCharge = makeFile({ id: "t1", detected_type: "charge_detail", status: "parsed", row_count: 0 });
    const zipParent = makeFile({ id: "z0", detected_type: "zip", status: "parsed", row_count: 0 });
    expect(isEmptyTemplateUpload(emptyCharge)).toBe(true);
    expect(fileBucket(emptyCharge)).toBe("failed");
    expect(isEmptyTemplateUpload(zipParent)).toBe(false);
    expect(fileBucket(zipParent)).toBe("ready");
    expect(FILES_PER_SECTION).toBe(20);

    const versioned837P = makeFile({
      id: "837p-jan",
      original_name: "837P_2026-01.837",
      detected_type: "837P",
      status: "parsed",
      row_count: 176,
      error: { replaced_by_newer: [{ file: "837P_2026-02.837", count: 6 }] },
    });
    expect(fileBucket(versioned837P)).toBe("ready");
  });

  it("fails an uploaded template that contains only example rows with the exact message", async () => {
    const tpl = UPLOAD_TEMPLATES.find((t) => t.key === "charges")!;
    const csvBytes = new TextEncoder().encode(templateCsv(tpl));
    let recordedStatus: Record<string, unknown> | null = null;

    const db = {
      from(table: string) {
        const state: Record<string, unknown> = {};
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          or: () => chain,
          in: () => chain,
          neq: () => chain,
          is: () => chain,
          order: () => chain,
          limit: () => chain,
          range: () => chain,
          then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
          maybeSingle: async () => ({ data: null, error: null }),
          single: async () => {
            if (table === "files") {
              return {
                data: {
                  id: "file-empty-tpl",
                  org_id: "org-test",
                  original_name: "charges-template.csv",
                  storage_path: "org-test/charges-template.csv",
                  detected_type: null,
                  status: "uploaded",
                  error: null,
                  parent_file_id: null,
                },
                error: null,
              };
            }
            if (table === "organizations") {
              return { data: { group_npi: "1234567893", pm_system: null }, error: null };
            }
            return { data: null, error: null };
          },
          update: (vals: Record<string, unknown>) => {
            Object.assign(state, vals);
            if (table === "files") recordedStatus = vals;
            return { eq: async () => ({ error: null }) };
          },
        };
        return chain;
      },
      rpc: async (name: string) => {
        if (name === "bind_upload_content") return { data: "file-empty-tpl", error: null };
        return { data: null, error: null };
      },
      storage: {
        from: () => ({
          download: async () => ({ data: new Blob([csvBytes]), error: null }),
        }),
      },
    };

    const result = await processFile(db as never, "file-empty-tpl");
    expect(result).toEqual({ status: "failed", rows: 0 });
    expect(recordedStatus).toMatchObject({
      status: "failed",
      detected_type: "charge_detail",
      row_count: 0,
      error: {
        code: "TEMPLATE_EXAMPLE_ONLY",
        message: EMPTY_TEMPLATE_MESSAGE,
      },
    });
  });
});