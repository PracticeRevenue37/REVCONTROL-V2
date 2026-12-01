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
      update(patch: Record<string, unknown>) {
        return {
          eq: async (col: string, val: unknown) => {
            for (let i = 0; i < rows.length; i++) {
              if (rows[i]?.[col] === val) rows[i] = { ...rows[i], ...patch };
            }
            return { data: null, error: null };
          },
        };
      },
      delete() {
        const filters: [string, unknown][] = [];
        const chain = {
          eq(col: string, val: unknown) {
            filters.push([col, val]);
            return chain;
          },
          async in(col: string, vals: unknown[]) {
            const set = new Set(vals);
            for (let i = rows.length - 1; i >= 0; i--) {
              const r = rows[i]!;
              if (set.has(r[col]) && filters.every(([c, v]) => r[c] === v)) rows.splice(i, 1);
            }
            return { data: null, error: null };
          },
        };
        return chain;
      },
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

  it("enriches an already-confirmed payer's payer_type and financial_class from CLP06 MC", async () => {
    const mc835 =
      ISA +
      "ST*835*0010~" +
      "BPR*I*72.00*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20260501~" +
      "TRN*1*MC260501*1135555501~" +
      "N1*PR*MERCY CARE AHCCCS~REF*2U*86052~" +
      "CLP*SAMPLE-MC-1*1*150*72*0*MC*ICNMC1*11*1~" +
      "SVC*HC:99213*150*72**1~CAS*CO*45*78~AMT*B6*72~" +
      "SE*10*0010~IEA*1*000000001~";
    const { db, tables } = paymentDb(
      [{ id: "file-mc", original_name: "835_MercyCare_2026-05.835", detected_type: "835" }],
      [
        {
          id: "line-mc-1",
          claim_id: "claim-mc-1",
          line_no: 1,
          cpt: "99213",
          charge: 150,
          claims: { claim_number: "SAMPLE-MC-1", payer_id: "payer-mc" },
        },
      ],
    );
    tables["payers"]?.push({
      id: "payer-mc",
      name: "MERCY CARE AHCCCS",
      payer_id_edi: "86052",
      payer_type: "other",
      financial_class: null,
      standard_name: "Medicaid",
      standard_confirmed: true,
      confirmed: true,
    });
    const errors: { row: number; reason: string }[] = [];
    expect(await applyPayments(db, "SAMPLE-TEST-org", "file-mc", parse835(mc835), errors, new Map())).toBe(1);
    expect(errors).toEqual([]);
    const p = tables["payers"]?.find((r) => r["id"] === "payer-mc");
    expect(p?.["payer_type"]).toBe("medicaid");
    expect(p?.["financial_class"]).toBe("Medicaid");
  });

  it("preserves prior paid/allowed adjudication when a resubmitted claim 835 sends $0 OA-23 in any order or same file", async () => {
    const decPaid =
      ISA +
      "ST*835*0021~" +
      "BPR*I*76.50*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20251225~" +
      "TRN*1*EFT001*1135555501~N1*PR*AETNA~REF*2U*60054~" +
      "CLP*SAMPLE-RESUB-1*1*165*76.50*30*CI*ICN1*11*1~" +
      "SVC*HC:99213*150*76.50**1~CAS*CO*45*43.50~CAS*PR*3*30~AMT*B6*106.50~" +
      "SVC*HC:81002*15*0**1~CAS*CO*4*15~" +
      "CLP*SAMPLE-DED-1*1*150*0*106.50*CI*ICN2*11*1~" +
      "SVC*HC:99213*150*0**1~CAS*CO*45*43.50~CAS*PR*1*106.50~AMT*B6*106.50~" +
      "SE*16*0021~IEA*1*000000001~";
    const janResub =
      ISA +
      "ST*835*0022~" +
      "BPR*I*10.65*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20260115~" +
      "TRN*1*EFT002*1135555501~N1*PR*AETNA~REF*2U*60054~" +
      "CLP*SAMPLE-RESUB-1*1*165*10.65*0*CI*ICN3*11*1~" +
      "SVC*HC:99213*150*0**1~CAS*OA*23*150~" +
      "SVC*HC:81002*15*10.65**1~CAS*CO*45*4.35~AMT*B6*10.65~" +
      "CLP*SAMPLE-DED-1*1*150*0*0*CI*ICN4*11*1~" +
      "SVC*HC:99213*150*0**1~CAS*OA*23*150~" +
      "SE*15*0022~IEA*1*000000001~";
    const lines = () => [
      { id: "l-1", claim_id: "c-1", line_no: 1, cpt: "99213", charge: 150, claims: { claim_number: "SAMPLE-RESUB-1", payer_id: "p-1" } },
      { id: "l-2", claim_id: "c-1", line_no: 2, cpt: "81002", charge: 15, claims: { claim_number: "SAMPLE-RESUB-1", payer_id: "p-1" } },
      { id: "l-3", claim_id: "c-2", line_no: 1, cpt: "99213", charge: 150, claims: { claim_number: "SAMPLE-DED-1", payer_id: "p-1" } },
    ];
    const files = [
      { id: "f-dec", original_name: "835_Aetna_2025-12.835", detected_type: "835" },
      { id: "f-jan", original_name: "835_Aetna_2026-01.835", detected_type: "835" },
    ];

    // 1. Chronological order (Dec then Jan)
    const fwd = paymentDb(files, lines());
    fwd.tables["payers"]?.push({ id: "p-1", name: "AETNA", payer_id_edi: "60054", payer_type: "commercial", standard_confirmed: true });
    const fwdErr: { row: number; reason: string }[] = [];
    await applyPayments(fwd.db, "SAMPLE-TEST-org", "f-dec", parse835(decPaid), fwdErr, new Map());
    await applyPayments(fwd.db, "SAMPLE-TEST-org", "f-jan", parse835(janResub), fwdErr, new Map());
    expect(fwdErr).toEqual([]);
    expect(fwd.tables["remits"]?.find((r) => r["claim_line_id"] === "l-1")?.["paid"]).toBe(76.5);
    expect(fwd.tables["remits"]?.find((r) => r["claim_line_id"] === "l-2")?.["paid"]).toBe(10.65);
    expect(fwd.tables["remits"]?.find((r) => r["claim_line_id"] === "l-3")?.["allowed"]).toBe(106.5);
    expect(fwd.tables["remits"]?.find((r) => r["claim_line_id"] === "l-3")?.["patient_resp"]).toBe(106.5);
    expect(fwd.tables["denials"]?.filter((d) => d["carc"] === "23")).toHaveLength(0);

    // 2. Reverse order (Jan OA-23 first, then Dec paid)
    const rev = paymentDb(files, lines());
    rev.tables["payers"]?.push({ id: "p-1", name: "AETNA", payer_id_edi: "60054", payer_type: "commercial", standard_confirmed: true });
    const revErr: { row: number; reason: string }[] = [];
    await applyPayments(rev.db, "SAMPLE-TEST-org", "f-jan", parse835(janResub), revErr, new Map());
    await applyPayments(rev.db, "SAMPLE-TEST-org", "f-dec", parse835(decPaid), revErr, new Map());
    expect(revErr).toEqual([]);
    expect(rev.tables["remits"]?.find((r) => r["claim_line_id"] === "l-1")?.["paid"]).toBe(76.5);
    expect(rev.tables["remits"]?.find((r) => r["claim_line_id"] === "l-2")?.["paid"]).toBe(10.65);
    expect(rev.tables["remits"]?.find((r) => r["claim_line_id"] === "l-3")?.["allowed"]).toBe(106.5);
    expect(rev.tables["remits"]?.find((r) => r["claim_line_id"] === "l-3")?.["patient_resp"]).toBe(106.5);
    expect(rev.tables["denials"]?.filter((d) => d["carc"] === "23")).toHaveLength(0);

    // 3. Both checks in the same 835 file
    const combined =
      ISA +
      "ST*835*0023~" +
      "BPR*I*87.15*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20261001~" +
      "TRN*1*EFT003*1135555501~N1*PR*AETNA~REF*2U*60054~" +
      "CLP*SAMPLE-RESUB-1*1*165*76.50*30*CI*ICN5*11*1~" +
      "SVC*HC:99213*150*76.50**1~CAS*CO*45*43.50~CAS*PR*3*30~AMT*B6*106.50~" +
      "SVC*HC:81002*15*0**1~CAS*CO*4*15~" +
      "BPR*I*10.65*C*ACH*CCP*01*999999999*DA*1234567890*1135555501**01*999988880*DA*5550001234*20261029~" +
      "TRN*1*EFT004*1135555501~N1*PR*AETNA~REF*2U*60054~" +
      "CLP*SAMPLE-RESUB-1*1*165*10.65*0*CI*ICN6*11*1~" +
      "SVC*HC:99213*150*0**1~CAS*OA*23*150~" +
      "SVC*HC:81002*15*10.65**1~CAS*CO*45*4.35~AMT*B6*10.65~" +
      "SE*18*0023~IEA*1*000000001~";
    const same = paymentDb([{ id: "f-oct", original_name: "835_Aetna_2026-10.835", detected_type: "835" }], lines());
    same.tables["payers"]?.push({ id: "p-1", name: "AETNA", payer_id_edi: "60054", payer_type: "commercial", standard_confirmed: true });
    const sameErr: { row: number; reason: string }[] = [];
    await applyPayments(same.db, "SAMPLE-TEST-org", "f-oct", parse835(combined), sameErr, new Map());
    expect(sameErr).toEqual([]);
    const r1 = same.tables["remits"]?.find((r) => r["claim_line_id"] === "l-1");
    expect(r1?.["paid"]).toBe(76.5);
    expect(r1?.["allowed"]).toBe(106.5);
    expect(r1?.["adjustments"]).toEqual([
      { group: "CO", carc: "45", amount: 43.5 },
      { group: "PR", carc: "3", amount: 30 },
    ]);
    expect(same.tables["remits"]?.find((r) => r["claim_line_id"] === "l-2")?.["paid"]).toBe(10.65);
  });
});