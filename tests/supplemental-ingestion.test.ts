import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  hashSupplementalIdentity, mapColumns, parseCsv, processFile,
  rejectionRowsToRecords, writePatientAr,
} from "@/backend/fns/parse-file.server";
import type { SupabaseClient } from "@supabase/supabase-js";

const fixture = readFileSync(new URL("./fixtures/supplemental-rejections.csv", import.meta.url), "utf8");
const syntheticKey = "unit-test-supplemental-key-not-a-production-secret";

function ingestion(bytes: Uint8Array, enabled = true, name = "synthetic.csv") {
  const file: Record<string, unknown> = { id: "synthetic-file", org_id: "synthetic-org", storage_path: "synthetic/path", original_name: name, status: "uploaded", detected_type: null };
  const saved: Record<string, unknown>[][] = [];
  const writes: string[] = [];
  const calls: string[] = [];
  const db = {
    from(table: string) {
      let action = "select";
      let values: unknown;
      let claimKeys: string[] = [];
      const result = () => {
        if (action !== "select") {
          writes.push(table);
          if (table === "files" && action === "update") Object.assign(file, values);
          if (table === "rejection_events" || table === "patient_ar_snapshots") saved.push(values as Record<string, unknown>[]);
          return { data: null, error: null };
        }
        return { data: table === "files" ? file : table === "organizations" ? { group_npi: null, pm_system: null } : table === "claims" ? claimKeys.map(claim_number => ({ id: `id-${claim_number}`, claim_number })) : [], error: null };
      };
      const q = {
        select() { return q; }, eq() { return q; }, or() { return q; }, order() { return q; }, range() { return q; }, limit() { return q; },
        in(_column: string, keys: string[]) { claimKeys = keys; return q; },
        update(v: unknown) { action = "update"; values = v; return q; },
        insert(v: unknown) { action = "insert"; values = v; return q; },
        upsert(v: unknown) { action = "upsert"; values = v; return q; },
        single: async () => result(),
        then(resolve: (r: ReturnType<typeof result>) => unknown) { return Promise.resolve(result()).then(resolve); },
      };
      return q;
    },
    rpc: async (fn: string) => {
      calls.push(fn);
      return { data: fn === "bind_upload_content" ? "synthetic-file" : fn === "_supplemental_enabled" ? enabled : null, error: null };
    },
    storage: { from: () => ({ download: async () => ({ data: new Blob([bytes.slice().buffer]), error: null }) }) },
  };
  return { db: db as unknown as SupabaseClient, file, saved, writes, calls };
}

beforeEach(() => vi.stubEnv("PHI_SALT", syntheticKey));
afterEach(() => vi.unstubAllEnvs());

describe("approved supplemental ingestion rules", () => {
  it("imports all 69 claim rows, including both implementation error code formats", async () => {
    const fake = ingestion(new TextEncoder().encode(fixture));
    expect(await processFile(fake.db, "synthetic-file", true)).toEqual({ status: "parsed", rows: 69, type: "rejection_report" });
    const rows = fake.saved.flat();
    expect(rows).toHaveLength(69);
    expect(rows.every(r => r["scope"] === "claim" && r["claim_id"] !== null)).toBe(true);
    expect(rows.filter(r => r["rejection_code"] === "IK5*R")).toHaveLength(18);
    expect(rows.filter(r => r["rejection_code"] === "IK3*NM1*8 / IK4*9*67")).toHaveLength(9);
    expect(rows.filter(r => r["status"] === "open")).toHaveLength(11);
    expect(rows.filter(r => r["status"] === "fixed")).toHaveLength(58);
    expect(rows.filter(r => r["status"] === "fixed" && Number(r["reported_days"]) > 2)).toHaveLength(53);
    const fixed = rows.filter(r => r["status"] === "fixed");
    expect(Number((fixed.reduce((sum, r) => sum + Number(r["reported_days"]), 0) / fixed.length).toFixed(2))).toBe(5.78);
    expect(rows.filter(r => r["reason_category"] === "Eligibility or subscriber information")).toHaveLength(23);
    expect(rows.filter(r => r["reason_category"] === "Provider identification")).toHaveLength(20);
    expect(rows.filter(r => r["reason_category"] === "Transaction syntax or implementation error")).toHaveLength(18);
    expect(rows.filter(r => r["reason_category"] === "Diagnosis information")).toHaveLength(8);
    expect(fake.calls).toContain("_supplemental_enabled");
    expect(fake.calls).not.toContain("supplemental_audit_enabled");
  });

  it("keeps all 27 Source=999 spreadsheet records claim-scoped", () => {
    const rows = parseCsv(fixture), mapping = mapColumns(rows, "rejection_report");
    const source = mapping.map["rejection_source"];
    if (source === undefined) throw new Error("Synthetic Source column missing");
    const selected = rows.slice(1).filter(row => row[source] === "999");
    expect(selected).toHaveLength(27);
    expect(rejectionRowsToRecords(selected, mapping.map, 1, []).every(row => row.scope === "claim")).toBe(true);
  });

  it("allows exactly the approved code alphabet and a 40-character maximum", () => {
    const header = ["Claim ID", "Rejection Code", "Status"];
    const codes = ["AZ09*:/ -", "A".repeat(40), "A".repeat(41), "CODE_1", "CODE.1", "<script>"];
    const rows = [header, ...codes.map((code, i) => [`SYN-${i}`, code, "Open"])];
    const errors: { row: number; reason: string }[] = [];
    const records = rejectionRowsToRecords(rows.slice(1), mapColumns(rows, "rejection_report").map, 1, errors);
    expect(records.map(r => r.code)).toEqual(["AZ09*:/ -".trim(), "A".repeat(40)]);
    expect(errors).toHaveLength(4);
  });

  it("uses HMAC-SHA256 with separate organization and entity domains", async () => {
    const expected = createHmac("sha256", syntheticKey).update(JSON.stringify(["supplemental-audit", "patient", "synthetic-org", "SYN-1"])).digest("hex");
    expect(await hashSupplementalIdentity("synthetic-org", "SYN-1", "patient")).toBe(expected);
    expect(await hashSupplementalIdentity("other-synthetic-org", "SYN-1", "patient")).not.toBe(expected);
    expect(await hashSupplementalIdentity("synthetic-org", "SYN-1", "claim")).not.toBe(expected);
  });

  it("excludes credits without netting them against duplicate patient bucket balances", async () => {
    const rows = [["As of", "Patient account", "0-30", "31-60", "61-90", "91-120", "120+"],
      ["2026-11-30", "SYN-1", "10", "-5", "0", "20", "30"],
      ["2026-11-30", "SYN-1", "15", "7", "0", "5", "10"]];
    const fake = ingestion(new Uint8Array()), errors: { row: number; reason: string }[] = [];
    expect(await writePatientAr(fake.db, "synthetic-org", "synthetic-file", rows.slice(1), mapColumns(rows, "patient_ar").map, errors, 1)).toEqual({ rows: 5, excludedCredits: 1 });
    expect(errors).toEqual([]);
    expect(fake.saved.flat().map(r => [r["bucket"], r["balance"]]).sort()).toEqual([["0-30", 25], ["120+", 40], ["31-60", 7], ["61-90", 0], ["91-120", 25]].sort());
  });

  it("accepts a credit-only patient file and records the exclusion warning", async () => {
    const csv = "As of,Patient account,0-30,31-60,61-90,91-120,120+\n2026-11-30,SYN-1,-1,-2,-3,-4,-5";
    const fake = ingestion(new TextEncoder().encode(csv));
    expect(await processFile(fake.db, "synthetic-file", true)).toMatchObject({ status: "parsed", rows: 0 });
    expect(fake.file["error"]).toMatchObject({ code: "PATIENT_AR_CREDITS_EXCLUDED", message: "5 credit balances excluded" });
    expect(fake.saved).toEqual([]);
  });

  it.each([
    ["rejection.csv", fixture],
    ["patient.csv", "As of,Patient account,0-30,31-60,61-90,91-120,120+\n2026-11-30,SYN-1,1,2,3,4,5"],
    ["raw999.txt", "ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*RECEIVER       *261201*1200*^*00501*000000001*0*T*:~ST*999*1*005010X231A1~AK1*HC*1~AK2*837*1~IK5*R~AK9*R*1*1*0~SE*6*1~IEA*1*000000001~"],
    ["raw277.txt", "ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*RECEIVER       *261201*1200*^*00501*000000001*0*T*:~ST*277*1*005010X214~HL*4*3*PT~TRN*2*SYN-1~STC*A7:21*20261201~SE*5*1~IEA*1*000000001~"],
  ])("does not fail or write supplemental evidence when %s is detected with its gate off", async (name, input) => {
    const fake = ingestion(new TextEncoder().encode(input), false, name);
    expect(await processFile(fake.db, "synthetic-file", true)).toMatchObject({ status: "needs_mapping", rows: 0 });
    expect(fake.file["error"]).toEqual({ code: "SUPPLEMENTAL_DISABLED", message: "Not used - feature not enabled" });
    expect(fake.writes.every(table => table === "files")).toBe(true);
  });

  it("does not ingest supplemental rows without the server HMAC secret", async () => {
    vi.stubEnv("PHI_SALT", "");
    const fake = ingestion(new TextEncoder().encode(fixture));
    expect(await processFile(fake.db, "synthetic-file", true)).toMatchObject({ status: "needs_mapping", rows: 0 });
    expect(fake.saved).toEqual([]);
    await expect(hashSupplementalIdentity("synthetic-org", "SYN-1", "claim")).rejects.toThrow("SUPPLEMENTAL_KEY_MISSING");
  });
});