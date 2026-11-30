import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyPayments, parse835 } from "@/backend/fns/parse-file.server";

const edi = "ISA*00*          *00*          *ZZ*SAMPLE-TEST    *ZZ*RECEIVER       *261101*1200*^*00501*000000001*0*T*:~" +
  "ST*835*1~CLP*SAMPLE-TEST-1*1*100*80*0~SVC*HC:99213*100*80~CAS*CO*45*20~" +
  "CLP*SAMPLE-TEST-2*4*100*0*0~SVC*HC:99213*100*0~CAS*CO*50*100~SE*8*1~";

function paymentDb(
  files: Record<string, unknown>[] = [
    { id: "835", original_name: "sample-test.835", detected_type: "835" },
  ],
  claimLines: Record<string, unknown>[] = [1, 2].map((i) => ({
    id: `line-${i}`,
    claim_id: `claim-${i}`,
    line_no: 1,
    cpt: "99213",
    charge: 100,
    claims: { claim_number: `SAMPLE-TEST-${i}`, payer_id: null },
  })),
) {
  const tables: Record<string, Record<string, unknown>[]> = {
    files,
    claim_lines: claimLines,
    remits: [], denials: [], payers: [],
  };
  const conflicts: string[] = [];
  const db = { from(table: string) {
    const rows = tables[table];
    if (!rows) throw new Error("Unexpected table");
    const q = {
      select() { return q; }, eq() { return q; }, order() { return q; }, range() { return q; },
      async insert(value: Record<string, unknown>) {
        const row = { id: `${table}-${rows.length + 1}`, ...value };
        rows.push(row);
        return { data: row, error: null };
      },
      single() {
        return Promise.resolve({ data: rows[rows.length - 1] ?? null, error: null });
      },
      async upsert(values: Record<string, unknown>[], options: { onConflict: string }) {
        conflicts.push(`${table}:${options.onConflict}`);
        const seen = new Set<unknown>();
        for (const value of values) {
          const key = value[options.onConflict];
          if (seen.has(key)) {
            return {
              data: null,
              error: { message: "ON CONFLICT DO UPDATE command cannot affect row a second time" },
            };
          }
          seen.add(key);
        }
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

const ISA =
  "ISA*00*          *00*          *ZZ*SAMPLE-TEST    *ZZ*RECEIVER       *260401*1200*^*00501*000000001*0*P*:~";

const march835 =
  ISA +
  "ST*835*0001~" +
  "BPR*I*43.43*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20260304~" +
  "TRN*1*MCR2603040001*1135555501~" +
  "N1*PR*MEDICARE PART B - NGS~" +
  "CLP*SAMPLE-C260563*1*190*43.43*11.08*MB*MCR1*11*1~" +
  "SVC*HC:92557*140*32.3**1~CAS*CO*45*98.8**253*0.66~CAS*PR*2*8.24~REF*6R*SAMPLE-C260563-1~AMT*B6*41.2~" +
  "SVC*HC:92567*50*11.13**1~CAS*CO*45*35.8**253*0.23~CAS*PR*2*2.84~REF*6R*SAMPLE-C260563-2~AMT*B6*14.2~" +
  "SE*16*0001~IEA*1*000000001~";

const aprilReversalAndRepay835 =
  ISA +
  "ST*835*0002~" +
  "BPR*I*39.75*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20260401~" +
  "TRN*1*MCR2604010002*1135555501~" +
  "N1*PR*MEDICARE PART B - NGS~" +
  "CLP*SAMPLE-C260563*22*-190*-43.43*-11.08*MB*MCR1*11*1~" +
  "SVC*HC:92557*-140*-32.3**1~CAS*CO*45*-98.8**253*-0.66~CAS*PR*2*-8.24~REF*6R*SAMPLE-C260563-1~AMT*B6*-41.2~" +
  "SVC*HC:92567*-50*-11.13**1~CAS*CO*45*-35.8**253*-0.23~CAS*PR*2*-2.84~REF*6R*SAMPLE-C260563-2~AMT*B6*-14.2~" +
  "CLP*SAMPLE-C260563*1*190*39.75*10.14*MB*MCR2*11*1~" +
  "SVC*HC:92557*140*28.62**1~CAS*CO*45*103.5**253*0.58~CAS*PR*2*7.3~REF*6R*SAMPLE-C260563-1~AMT*B6*36.5~" +
  "SVC*HC:92567*50*11.13**1~CAS*CO*45*35.8**253*0.23~CAS*PR*2*2.84~REF*6R*SAMPLE-C260563-2~AMT*B6*14.2~" +
  "SE*27*0002~IEA*1*000000001~";

const aprilStandaloneReversal835 =
  ISA +
  "ST*835*0003~" +
  "BPR*I*-43.43*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20260401~" +
  "TRN*1*MCR2604010003*1135555501~" +
  "N1*PR*MEDICARE PART B - NGS~" +
  "CLP*SAMPLE-C260563*22*-190*-43.43*-11.08*MB*MCR1*11*1~" +
  "SVC*HC:92557*-140*-32.3**1~CAS*CO*45*-98.8**253*-0.66~CAS*PR*2*-8.24~REF*6R*SAMPLE-C260563-1~AMT*B6*-41.2~" +
  "SVC*HC:92567*-50*-11.13**1~CAS*CO*45*-35.8**253*-0.23~CAS*PR*2*-2.84~REF*6R*SAMPLE-C260563-2~AMT*B6*-14.2~" +
  "SE*16*0003~IEA*1*000000001~";

const reversalLines = () => [
  {
    id: "line-92557",
    claim_id: "claim-1",
    line_no: 1,
    cpt: "92557",
    charge: 140,
    claims: { claim_number: "SAMPLE-C260563", payer_id: "payer-1" },
  },
  {
    id: "line-92567",
    claim_id: "claim-1",
    line_no: 2,
    cpt: "92567",
    charge: 50,
    claims: { claim_number: "SAMPLE-C260563", payer_id: "payer-1" },
  },
];

describe("835 claim reversals (CLP02 = 22) and corrected re-payments", () => {
  it("parses negative reversal and corrected re-payment segments with line numbers and CAS amounts", () => {
    const recs = parse835(aprilReversalAndRepay835);
    expect(recs).toHaveLength(4);
    expect(recs[0]?.status).toBe("22");
    expect(recs[0]?.billed).toBe(-140);
    expect(recs[0]?.allowed).toBe(-41.2);
    expect(recs[0]?.paid).toBe(-32.3);
    expect(recs[0]?.patient_resp).toBe(-8.24);
    expect(recs[0]?.line_no).toBe(1);
    expect(recs[0]?.cas_adjustments).toEqual([
      { group: "CO", carc: "45", amount: -98.8 },
      { group: "CO", carc: "253", amount: -0.66 },
      { group: "PR", carc: "2", amount: -8.24 },
    ]);
    expect(recs[2]?.status).toBe("1");
    expect(recs[2]?.paid).toBe(28.62);
    expect(recs[2]?.allowed).toBe(36.5);
    expect(recs[2]?.patient_resp).toBe(7.3);
  });

  it("nets reversal + corrected re-payment against original payment without duplicate-row crash or double counting", async () => {
    const { db, tables } = paymentDb(
      [
        { id: "file-mar", original_name: "835_Medicare_2026-03.835", detected_type: "835" },
        { id: "file-apr", original_name: "835_Medicare_2026-04.835", detected_type: "835" },
      ],
      reversalLines(),
    );
    tables["payers"]?.push({ id: "payer-1", name: "MEDICARE PART B - NGS" });
    const errors: { row: number; reason: string }[] = [];

    expect(await applyPayments(db, "SAMPLE-TEST-org", "file-mar", parse835(march835), errors, new Map())).toBe(2);
    expect(errors).toEqual([]);

    // Apply April reversal + corrected re-payment, then replay 5 times to confirm idempotency
    for (let i = 0; i < 5; i++) {
      const overlap = new Map<string, string>();
      expect(
        await applyPayments(db, "SAMPLE-TEST-org", "file-apr", parse835(aprilReversalAndRepay835), errors, overlap),
      ).toBe(2);
      expect(errors).toEqual([]);
      expect(overlap.size).toBe(0);
    }

    const r1 = tables["remits"]?.find((r) => r["claim_line_id"] === "line-92557");
    const r2 = tables["remits"]?.find((r) => r["claim_line_id"] === "line-92567");
    const cl1 = tables["claim_lines"]?.find((r) => r["id"] === "line-92557");
    const cl2 = tables["claim_lines"]?.find((r) => r["id"] === "line-92567");

    expect(r1?.["paid"]).toBe(28.62);
    expect(r1?.["allowed"]).toBe(36.5);
    expect(r1?.["patient_resp"]).toBe(7.3);
    expect(r1?.["billed"]).toBe(140);
    expect(r1?.["claim_status_code"]).toBe("1");
    expect(r1?.["check_date"]).toBe("2026-04-01");
    expect(r1?.["adjustments"]).toEqual([
      { group: "CO", carc: "45", amount: 103.5 },
      { group: "CO", carc: "253", amount: 0.58 },
      { group: "PR", carc: "2", amount: 7.3 },
    ]);
    expect(cl1?.["paid"]).toBe(28.62);
    expect(cl1?.["allowed"]).toBe(36.5);
    expect(r2?.["paid"]).toBe(11.13);
    expect(cl2?.["paid"]).toBe(11.13);
    expect(tables["denials"]).toHaveLength(0);

    // Re-running older March 835 must not overwrite newer April net payment
    expect(await applyPayments(db, "SAMPLE-TEST-org", "file-mar", parse835(march835), errors, new Map())).toBe(0);
    expect(tables["remits"]?.find((r) => r["claim_line_id"] === "line-92557")?.["paid"]).toBe(28.62);
    expect(tables["claim_lines"]?.find((r) => r["id"] === "line-92557")?.["paid"]).toBe(28.62);
  });

  it("heals partial state on retry when remits already hold April while claim_lines still hold March", async () => {
    const { db, tables } = paymentDb(
      [
        { id: "file-mar", original_name: "835_Medicare_2026-03.835", detected_type: "835" },
        { id: "file-apr", original_name: "835_Medicare_2026-04.835", detected_type: "835" },
      ],
      [
        ...reversalLines().map((l) =>
          l.id === "line-92557" ? { ...l, paid: 32.3, allowed: 41.2 } : { ...l, paid: 11.13, allowed: 14.2 },
        ),
      ],
    );
    tables["payers"]?.push({ id: "payer-1", name: "MEDICARE PART B - NGS" });
    tables["remits"]?.push({
      claim_line_id: "line-92557",
      source_file_id: "file-apr",
      claim_status_code: "1",
      billed: 140,
      allowed: 36.5,
      paid: 28.62,
      patient_resp: 7.3,
      check_date: "2026-04-01",
      check_number: "MCR2604010002",
    });
    const errors: { row: number; reason: string }[] = [];
    expect(
      await applyPayments(db, "SAMPLE-TEST-org", "file-apr", parse835(aprilReversalAndRepay835), errors, new Map()),
    ).toBe(2);
    expect(errors).toEqual([]);
    expect(tables["claim_lines"]?.find((r) => r["id"] === "line-92557")?.["paid"]).toBe(28.62);
    expect(tables["claim_lines"]?.find((r) => r["id"] === "line-92557")?.["allowed"]).toBe(36.5);
  });

  it("nets standalone reversal to $0 without creating a denial and stays idempotent on replay", async () => {
    const { db, tables } = paymentDb(
      [
        { id: "file-mar", original_name: "835_Medicare_2026-03.835", detected_type: "835" },
        { id: "file-rev", original_name: "835_Medicare_2026-04_rev.835", detected_type: "835" },
      ],
      reversalLines(),
    );
    tables["payers"]?.push({ id: "payer-1", name: "MEDICARE PART B - NGS" });
    const errors: { row: number; reason: string }[] = [];

    await applyPayments(db, "SAMPLE-TEST-org", "file-mar", parse835(march835), errors, new Map());
    for (let i = 0; i < 3; i++) {
      await applyPayments(db, "SAMPLE-TEST-org", "file-rev", parse835(aprilStandaloneReversal835), errors, new Map());
    }
    expect(errors).toEqual([]);
    const r1 = tables["remits"]?.find((r) => r["claim_line_id"] === "line-92557");
    const cl1 = tables["claim_lines"]?.find((r) => r["id"] === "line-92557");
    expect(r1?.["paid"]).toBe(0);
    expect(r1?.["allowed"]).toBe(0);
    expect(r1?.["patient_resp"]).toBe(0);
    expect(r1?.["billed"]).toBe(140);
    expect(r1?.["claim_status_code"]).toBe("22");
    expect(cl1?.["paid"]).toBe(0);
    expect(tables["denials"]).toHaveLength(0);
  });

  it("saves standalone negative reversal when no prior payment exists, then nets to $0 if older original arrives", async () => {
    const { db, tables } = paymentDb(
      [
        { id: "file-mar", original_name: "835_Medicare_2026-03.835", detected_type: "835" },
        { id: "file-rev", original_name: "835_Medicare_2026-04_rev.835", detected_type: "835" },
      ],
      reversalLines(),
    );
    tables["payers"]?.push({ id: "payer-1", name: "MEDICARE PART B - NGS" });
    const errors: { row: number; reason: string }[] = [];

    await applyPayments(db, "SAMPLE-TEST-org", "file-rev", parse835(aprilStandaloneReversal835), errors, new Map());
    expect(tables["remits"]?.find((r) => r["claim_line_id"] === "line-92557")?.["paid"]).toBe(-32.3);
    expect(tables["remits"]?.find((r) => r["claim_line_id"] === "line-92557")?.["billed"]).toBe(140);
    expect(tables["denials"]).toHaveLength(0);

    // Older March original arrives out of order -> nets once to $0 and keeps April reversal metadata
    await applyPayments(db, "SAMPLE-TEST-org", "file-mar", parse835(march835), errors, new Map());
    await applyPayments(db, "SAMPLE-TEST-org", "file-mar", parse835(march835), errors, new Map());
    const r1 = tables["remits"]?.find((r) => r["claim_line_id"] === "line-92557");
    expect(r1?.["paid"]).toBe(0);
    expect(r1?.["allowed"]).toBe(0);
    expect(r1?.["claim_status_code"]).toBe("22");
    expect(r1?.["check_date"]).toBe("2026-04-01");
    expect(tables["claim_lines"]?.find((r) => r["id"] === "line-92557")?.["paid"]).toBe(0);
  });
});