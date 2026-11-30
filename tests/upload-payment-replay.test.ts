import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyPayments, parse835 } from "@/backend/fns/parse-file.server";

const edi = "ISA*00*          *00*          *ZZ*SAMPLE-TEST    *ZZ*RECEIVER       *261101*1200*^*00501*000000001*0*T*:~" +
  "ST*835*1~CLP*SAMPLE-TEST-1*1*100*80*0~SVC*HC:99213*100*80~CAS*CO*45*20~" +
  "CLP*SAMPLE-TEST-2*4*100*0*0~SVC*HC:99213*100*0~CAS*CO*50*100~SE*8*1~";

function paymentDb() {
  const tables: Record<string, Record<string, unknown>[]> = {
    files: [{ id: "835", original_name: "sample-test.835", detected_type: "835" }],
    claim_lines: [1, 2].map((i) => ({ id: `line-${i}`, claim_id: `claim-${i}`, line_no: 1,
      cpt: "99213", charge: 100, claims: { claim_number: `SAMPLE-TEST-${i}`, payer_id: null } })),
    remits: [], denials: [], payers: [],
  };
  const conflicts: string[] = [];
  const db = { from(table: string) {
    const rows = tables[table];
    if (!rows) throw new Error("Unexpected table");
    const q = {
      select() { return q; }, eq() { return q; }, order() { return q; }, range() { return q; },
      async upsert(values: Record<string, unknown>[], options: { onConflict: string }) {
        conflicts.push(`${table}:${options.onConflict}`);
        for (const value of values) {
          const found = rows.findIndex((row) => row[options.onConflict] === value[options.onConflict]);
          if (found < 0) rows.push({ ...value });
          else rows[found] = { ...rows[found], ...value };
        }
        return { data: null, error: null };
      },
      then(resolve: (value: { data: Record<string, unknown>[]; error: null }) => unknown) {
        return Promise.resolve({ data: rows, error: null }).then(resolve);
      },
    };
    return q;
  } } as unknown as SupabaseClient;
  return { db, tables, conflicts };
}

describe("835 replay uses canonical replacement, never addition", () => {
  it("100 reads keep exactly two payments, $80 paid, and one $100 denial", async () => {
    const { db, tables, conflicts } = paymentDb();
    const timings: number[] = [];
    for (let read = 0; read < 100; read++) {
      const start = performance.now();
      const errors: { row: number; reason: string }[] = [];
      expect(await applyPayments(db, "SAMPLE-TEST-org", "835", parse835(edi), errors, new Map())).toBe(2);
      timings.push(performance.now() - start);
      expect(errors).toEqual([]);
      expect(tables['remits']).toHaveLength(2);
      expect(tables['remits']?.reduce((sum, row) => sum + Number(row['paid']), 0)).toBe(80);
      expect(tables['denials']).toHaveLength(1);
      expect(tables['denials']?.[0]?.['denied_amount']).toBe(100);
      expect(tables['claim_lines']?.reduce((sum, row) => sum + Number(row['paid']), 0)).toBe(80);
    }
    expect(new Set(conflicts)).toEqual(new Set(["remits:claim_line_id", "denials:claim_line_id", "claim_lines:id"]));
    const sorted = [...timings].sort((a, b) => a - b);
    console.info(`SAMPLE-TEST 835 parse + replay (2 lines, mock database): mean ${(timings.reduce((a, b) => a + b, 0) / 100).toFixed(3)} ms/file; p95 ${sorted[94]?.toFixed(3)} ms; 100 files ${timings.reduce((a, b) => a + b, 0).toFixed(3)} ms`);
  });
});