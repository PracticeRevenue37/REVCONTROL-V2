import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import * as XLSX from "xlsx";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  chargeRowsToClaims, detectSpreadsheetType, mapColumns, paymentRowsToRecords,
  processFile, readSpreadsheet,
} from "@/backend/fns/parse-file.server";
import { advanceUpload } from "@/backend/fns/upload-worker.server";

function uploadDb(name: string, bytes: Uint8Array) {
  const children: Record<string, unknown>[] = [];
  const updates: Record<string, unknown>[] = [];
  const calls: string[] = [];
  let insertStatements = 0;
  const db = {
    from(table: string) {
      if (table !== "files") throw new Error(`Unexpected ingestion during extraction: ${table}`);
      let action = "select";
      let inserted: Record<string, unknown> = {};
      let contentLookup = false;
      const result = () => ({ data: action === "insert" ? { id: `child-${children.length}` } :
        contentLookup ? [] : { id: "parent", org_id: "test-org", original_name: name,
          storage_path: "test/parent", status: "uploaded", detected_type: null, batch_id: "test-batch" }, error: null });
      const query = {
        select() { return query; },
        eq(field: string) { if (field === "content_sha256") contentLookup = true; return query; },
        in() { return query; },
        update(value: Record<string, unknown>) { action = "update"; updates.push(value); return query; },
        insert(value: Record<string, unknown> | Record<string, unknown>[]) {
          insertStatements++;
          action = "insert"; inserted = Array.isArray(value) ? (value[0] ?? {}) : value;
          children.push(...(Array.isArray(value) ? value : [value])); return query;
        },
        single: async () => result(),
        then(resolve: (r: ReturnType<typeof result>) => unknown) { return Promise.resolve(result()).then(resolve); },
      };
      return query;
    },
    rpc: async (fn: string) => {
      calls.push(fn);
      return { data: fn === "bind_upload_content" ? "parent" : true, error: null };
    },
    storage: { from: () => ({
      download: async (path: string) => {
        if (path !== "test/parent") throw new Error("Child parsed inline");
        return { data: new Blob([bytes.slice().buffer]), error: null };
      },
      upload: async () => ({ error: null }),
    }) },
  } as unknown as SupabaseClient;
  return { db, children, updates, calls, insertStatements: () => insertStatements };
}

describe("reported upload regressions", () => {
  it("preserves all four diagnoses and the second modifier from common CSV headers", () => {
    const headers = "claim_id,patient_account,date_of_service,rendering_npi,payer,cpt_hcpcs,charge,icd10_1,icd10_2,icd10_3,icd10_4,modifier_1,modifier_2".split(",");
    expect(detectSpreadsheetType([headers])).toBe("charge_detail");
    const { map, missing } = mapColumns([headers], "charge_detail");
    expect(missing).toEqual(["line_no"]);
    const errors: { row: number; reason: string }[] = [];
    const claims = chargeRowsToClaims([
      ["SAMPLE-TEST-1", "TEST-1", "2026-11-01", "1234567893", "SAMPLE-TEST Payer", "99213", "100", "L30.9", "L40.0", "Z12.83", "D22.9", "25", "59"],
    ], map, 1, errors);
    expect(errors).toEqual([]);
    expect(claims[0]?.lines[0]?.modifiers).toEqual(["25", "59"]);
    expect(claims[0]?.lines[0]?.icd10).toEqual(["L309", "L400", "Z1283", "D229"]);
  });
  it("maps paid_amount, denial_group, denial_reason_carc and remark_codes_rarc", () => {
    const headers = "claim_id,cpt_hcpcs,paid_amount,denial_group,denial_reason_carc,remark_codes_rarc,allowed_amount,check_date".split(",");
    expect(detectSpreadsheetType([headers])).toBe("payment_detail");
    const { map } = mapColumns([headers], "payment_detail");
    const records = paymentRowsToRecords([["SAMPLE-TEST-1", "99213", "20.50", "CO", "50;96", "N115;M15"]], map, 1, []);
    expect(records[0]).toMatchObject({ paid: 20.5, cpt: "99213", group: "CO", carcs: ["50", "96"], rarc: ["N115", "M15"] });
    expect(mapColumns([headers], "denial_report").map.denial_code).toBe(4);
  });
  it("reads an XLSX fee schedule as Excel with unchanged rates", () => {
    const rows = [["payer", "cpt_hcpcs", "allowed_amount"], ["SAMPLE-TEST Payer", "99213", "85.50"]];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Fees");
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    expect(readSpreadsheet(bytes)).toEqual(rows);
    expect(detectSpreadsheetType(readSpreadsheet(bytes))).toBe("fee_schedule");
  });
  it("does not reject a valid XLSX at the server content gate", async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["unknown", "columns"], ["TEST", "1"]]), "TEST");
    const fake = uploadDb("sample-test.xlsx", new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })));
    expect((await processFile(fake.db, "parent")).status).toBe("needs_mapping");
    expect(fake.children).toEqual([]);
  });
  it("advances exactly one persisted member and wakes the next without a browser request", async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["unknown", "columns"], ["TEST", "1"]]), "TEST");
    const fake = uploadDb("sample-test.xlsx", new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })));
    const rpc = fake.db.rpc.bind(fake.db);
    fake.db.rpc = (async (fn: string) => fn === "claim_next_background_upload"
      ? { data: "parent", error: null } : rpc(fn)) as typeof fake.db.rpc;
    expect(await advanceUpload(fake.db)).toEqual({ status: "needs_mapping" });
    expect(fake.calls.filter((fn) => fn === "bind_upload_content")).toHaveLength(1);
    expect(fake.calls).toContain("upload_refresh_archive");
    expect(fake.calls).not.toContain("upload_wake_worker");
  });
  it("rejects renamed ZIPs, damaged Excel, formulas, macros and external links", () => {
    expect(() => readSpreadsheet(zipSync({ "a.csv": strToU8("a,b\n1,2") }))).toThrow("EXCEL_CONTENT_REJECTED");
    const base = {
      "[Content_Types].xml": strToU8("<Types/>"), "xl/workbook.xml": strToU8("<workbook/>"),
      "xl/worksheets/sheet1.xml": strToU8("<worksheet/>"),
    };
    for (const extra of [
      { "xl/vbaProject.bin": strToU8("macro") },
      { "xl/worksheets/sheet1.xml": strToU8("<worksheet><f>WEBSERVICE()</f></worksheet>") },
      { "_rels/.rels": strToU8('<Relationship TargetMode="External"/>') },
      { "_rels/.rels": strToU8('<Relationship TargetMode="&#69;xternal"/>') },
    ]) expect(() => readSpreadsheet(zipSync({ ...base, ...extra }))).toThrow("EXCEL_ACTIVE_REJECTED");
    expect(() => readSpreadsheet(strToU8("PK\x03\x04broken"))).toThrow();
  });
  it.each([85, 100])("extracts %i mixed ZIP members without parsing any child inline", async (members) => {
    const isa = "ISA*00*          *00*          *ZZ*SAMPLE-TEST    *ZZ*RECEIVER       *261101*1200*^*00501*000000001*0*T*:~";
    const entries = Object.fromEntries(Array.from({ length: members }, (_, i) => {
      const kind = i % 3;
      const content = kind === 0 ? `${isa}ST*835*${i}~SE*2*${i}~IEA*1*000000001~` : kind === 1 ?
        `${isa}GS*HC*S*R*20261101*1200*1*X*005010X222A1~ST*837*${i}~SE*2*${i}~GE*1*1~IEA*1*000000001~` :
        `claim_id,cpt_hcpcs,charge\nSAMPLE-TEST-${i},99213,100\n`;
      return [`sample-test-${i}.${kind === 2 ? "csv" : "txt"}`, strToU8(content + " ".repeat(2400))];
    }));
    const zip = zipSync(entries, { level: 0 });
    const size = Math.max(225 * 1024, zip.length);
    const padded = new Uint8Array(size);
    padded.set(zip);
    new DataView(padded.buffer).setUint16(zip.length - 2, size - zip.length, true);
    const fake = uploadDb(`sample-test-${members}.zip`, padded);
    const start = Date.now();
    expect(await processFile(fake.db, "parent")).toMatchObject({ status: "parsed" });
    expect(Date.now() - start).toBeLessThan(10_000);
    expect(fake.children).toHaveLength(members);
    expect(fake.insertStatements()).toBe(1);
    console.info(`SAMPLE-TEST ZIP extraction: ${Date.now() - start} ms / ${members} members (mock storage/database)`);
    expect(fake.children.every((c) => c['status'] === "uploaded" && c['parent_file_id'] === "parent")).toBe(true);
    expect(fake.calls).not.toContain("upload_wake_worker");
    expect(fake.updates.at(-1)?.['error']).toMatchObject({ added: members, skipped: 0 });
  });
  it("stores no members when the last ZIP member has a corrupt CRC", async () => {
    const zip = zipSync({ "first.csv": strToU8("a,b\n1,2"), "last.csv": strToU8("c,d\n3,4") }, { level: 0 });
    const view = new DataView(zip.buffer);
    let directoryEntries = 0;
    for (let i = 0; i < zip.length - 46; i++) {
      if (view.getUint32(i, true) === 0x02014b50 && ++directoryEntries === 2)
        view.setUint32(i + 16, 0, true);
    }
    const fake = uploadDb("sample-test-corrupt.zip", zip);
    expect((await processFile(fake.db, "parent")).status).toBe("failed");
    expect(fake.children).toEqual([]);
  });
  it("skips identical ZIP members before the single bulk insert", async () => {
    const bytes = strToU8("claim_id,cpt_hcpcs,charge\nSAMPLE-TEST-1,99213,100\n");
    const fake = uploadDb("sample-test-duplicate.zip", zipSync({ "a.csv": bytes, "b.csv": bytes }));
    expect((await processFile(fake.db, "parent")).status).toBe("parsed");
    expect(fake.children).toHaveLength(1);
    expect(fake.insertStatements()).toBe(1);
    expect(fake.updates.at(-1)?.['error']).toMatchObject({ added: 1, skipped: 1 });
  });
  it("does not spin or swallow nonempty queue RPC failures", async () => {
    const calls: string[] = [];
    const db = { rpc: async (fn: string) => { calls.push(fn); return { data: null, error: { code: "42501" } }; } } as unknown as SupabaseClient;
    expect(await advanceUpload(db)).toEqual({ status: "failed" });
    expect(calls).toEqual(["claim_next_background_upload"]);
  });
});