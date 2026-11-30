import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import * as XLSX from "xlsx";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  chargeRowsToClaims, detectSpreadsheetType, mapColumns, paymentRowsToRecords,
  parse837P, processFile, readSpreadsheet, recognizedHeaders,
} from "@/backend/fns/parse-file.server";
import { advanceUpload } from "@/backend/fns/upload-worker.server";
import { inspectUpload } from "@/lib/file-security";

function build120Claim837P() {
  const isa =
    "ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*RECEIVER       *261130*1200*^*00501*000000120*0*P*:~";
  expect(isa.length).toBe(106);
  const payers = [
    "UNITEDHEALTHCARE",
    "EMPIRE BLUECROSS BLUESHIELD",
    "MEDICARE PART B",
    "AETNA",
    "HUMANA",
    "FIDELIS CARE",
  ];
  const body: string[] = [
    "ST*837*0001*005010X222A1",
    "BHT*0019*00*BATCH120*20261130*1200*CH",
    "NM1*41*2*SYNTHETIC PRACTICE*****46*1234567893",
    "NM1*40*2*CLEARINGHOUSE*****46*999999999",
    "HL*1**20*1",
    "NM1*85*2*SYNTHETIC PRACTICE*****XX*1234567893",
    "PRV*BI*PXC*231H00000X",
  ];
  for (let i = 1; i <= 120; i++) {
    const payer = payers[(i - 1) % payers.length]!;
    const day = String(((i - 1) % 28) + 1).padStart(2, "0");
    const clm = `SYNTH${String(i).padStart(4, "0")}`;
    body.push(
      `HL*${i + 1}*1*22*0`,
      "SBR*P*18*******CI",
      `NM1*IL*1*TESTLAST${i}*TESTFIRST${i}****MI*MEM${String(i).padStart(6, "0")}`,
      "DMG*D8*19800101*F",
      `NM1*PR*2*${payer}*****PI*PAY${(i - 1) % payers.length}`,
      `CLM*${clm}*150.00***11:B:1*Y*A*Y*Y`,
      "HI*ABK:H903",
      "NM1*82*1*CARTER*JAMES****XX*1111111111",
      "PRV*PE*PXC*231H00000X",
      "NM1*77*2*SYNTHETIC CLINIC*****XX*1234567893",
      "LX*1",
      "SV1*HC:92557*100.00*UN*1***1",
      `DTP*472*D8*202601${day}`,
      `REF*6R*${clm}L1`,
      "LX*2",
      "SV1*HC:92567*50.00*UN*1***1",
      `DTP*472*D8*202601${day}`,
      `REF*6R*${clm}L2`,
    );
  }
  body.push(`SE*${body.length + 1}*0001`);
  const segments = [isa, "GS*HC*SYNTHETIC*RECEIVER*20261130*1200*1*X*005010X222A1", ...body, "GE*1*1", "IEA*1*000000120"];
  return segments.map((s) => (s.endsWith("~") ? s : `${s}~`)).join("\n") + "\n";
}

function ingestionDb(
  file: { id: string; original_name: string; detected_type: string | null; bytes: Uint8Array },
  opts: {
    payers?: { id: string; name: string }[];
    providers?: { id: string; npi: string | null; full_name: string }[];
    injectPayerRaceOnce?: { name: string; existingId: string };
  } = {},
) {
  const payers = [...(opts.payers ?? [])];
  const providers = [...(opts.providers ?? [{ id: "prov-1", npi: "1111111111", full_name: "Dr. James Carter" }])];
  let racePending = opts.injectPayerRaceOnce ?? null;
  const claimsUpserted: Record<string, unknown>[] = [];
  const linesUpserted: Record<string, unknown>[] = [];
  const arUpserted: Record<string, unknown>[] = [];
  const feesInserted: Record<string, unknown>[] = [];
  const fileUpdates: Record<string, unknown>[] = [];
  let payerInsertAttempts = 0;
  const db = {
    from(table: string) {
      let action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
      let payload: unknown = null;
      let isSingle = false;
      let rangeStart = 0;
      const exec = () => {
        if (table === "files") {
          if (action === "update") {
            fileUpdates.push(payload as Record<string, unknown>);
            return { data: null, error: null };
          }
          const row = {
            id: file.id,
            org_id: "test-org",
            uploaded_by: "test-user",
            storage_path: `test/${file.id}`,
            original_name: file.original_name,
            detected_type: file.detected_type,
            status: "parsing",
            parent_file_id: "parent-zip",
            batch_id: "test-batch",
          };
          if (isSingle) return { data: row, error: null };
          return { data: rangeStart > 0 ? [] : [row], error: null };
        }
        if (table === "organizations") return { data: { group_npi: "1234567893", pm_system: null }, error: null };
        if (table === "providers") return { data: providers, error: null };
        if (table === "column_mappings") return { data: [], error: null };
        if (table === "audit_log") return { data: null, error: null };
        if (table === "payers") {
          if (action === "insert") {
            payerInsertAttempts++;
            const row = payload as { name: string };
            if (racePending && row.name.toLowerCase() === racePending.name.toLowerCase()) {
              payers.push({ id: racePending.existingId, name: racePending.name });
              racePending = null;
              return {
                data: null,
                error: { code: "23505", message: 'duplicate key value violates unique constraint "payers_org_name_uq"' },
              };
            }
            if (payers.some((p) => p.name.toLowerCase() === row.name.toLowerCase())) {
              return {
                data: null,
                error: { code: "23505", message: 'duplicate key value violates unique constraint "payers_org_name_uq"' },
              };
            }
            const created = { id: `payer-${payers.length + 1}`, name: row.name };
            payers.push(created);
            return { data: created, error: null };
          }
          return { data: [...payers], error: null };
        }
        if (table === "claims") {
          if (action === "upsert") {
            const chunk = payload as Record<string, unknown>[];
            claimsUpserted.push(...chunk);
            return {
              data: chunk.map((c, idx) => ({
                id: `claim-${claimsUpserted.length - chunk.length + idx + 1}`,
                claim_number: c["claim_number"],
                dos: c["dos"],
              })),
              error: null,
            };
          }
          return { data: [], error: null };
        }
        if (table === "claim_lines") {
          if (action === "upsert") linesUpserted.push(...(payload as Record<string, unknown>[]));
          return { data: null, error: null };
        }
        if (table === "ar_snapshots") {
          if (action === "upsert") arUpserted.push(...(payload as Record<string, unknown>[]));
          return { data: null, error: null };
        }
        if (table === "fee_schedules") {
          if (action === "insert") feesInserted.push(...(payload as Record<string, unknown>[]));
          return { data: null, error: null };
        }
        return { data: [], error: null };
      };
      const q = {
        select() { return q; },
        eq() { return q; },
        or() { return q; },
        in() { return q; },
        order() { return q; },
        range(from: number) { rangeStart = from; return q; },
        update(v: unknown) { action = "update"; payload = v; return q; },
        insert(v: unknown) { action = "insert"; payload = v; return q; },
        upsert(v: unknown) { action = "upsert"; payload = v; return q; },
        delete() { action = "delete"; return q; },
        single: async () => { isSingle = true; return exec(); },
        then(resolve: (r: ReturnType<typeof exec>) => unknown) { return Promise.resolve(exec()).then(resolve); },
      };
      return q;
    },
    rpc: async (fn: string) => ({ data: fn === "bind_upload_content" ? file.id : true, error: null }),
    storage: {
      from: () => ({
        download: async () => ({ data: new Blob([file.bytes.slice().buffer]), error: null }),
      }),
    },
  } as unknown as SupabaseClient;
  return {
    db,
    payers,
    claimsUpserted,
    linesUpserted,
    arUpserted,
    feesInserted,
    fileUpdates,
    payerInsertAttempts: () => payerInsertAttempts,
  };
}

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
  it("ingests a 120-claim X12 837P (ISA15=P, PRV, NM1*77, REF*6R) without colliding on camelCase vs ALL-CAPS payer names or insert races", async () => {
    process.env["PHI_KEY"] ??= "synthetic-test-phi-key-for-unit-tests-only";
    process.env["PHI_SALT"] ??= "synthetic-test-phi-salt-for-unit-tests-only";
    const x12 = build120Claim837P();
    const bytes = strToU8(x12);
    expect(inspectUpload(bytes)).toBe("837P");
    const parsed = parse837P(x12);
    expect(parsed).toHaveLength(120);
    expect(parsed.reduce((n, c) => n + c.lines.length, 0)).toBe(240);

    const fake = ingestionDb(
      { id: "file-837p-120", original_name: "837P_2026-02.837", detected_type: "837P", bytes },
      {
        payers: [
          { id: "payer-uhc", name: "UnitedHealthcare" },
          { id: "payer-bcbs", name: "Empire BlueCross BlueShield" },
        ],
        injectPayerRaceOnce: { name: "Aetna", existingId: "payer-aetna-race" },
      },
    );
    const out = await processFile(fake.db, "file-837p-120", true);
    expect(out).toEqual({ status: "parsed", rows: 240, type: "837P" });
    expect(fake.claimsUpserted).toHaveLength(120);
    expect(fake.linesUpserted).toHaveLength(240);
    expect(fake.claimsUpserted.filter((c) => c["payer_id"] === "payer-uhc")).toHaveLength(20);
    expect(fake.claimsUpserted.filter((c) => c["payer_id"] === "payer-bcbs")).toHaveLength(20);
    expect(fake.claimsUpserted.filter((c) => c["payer_id"] === "payer-aetna-race")).toHaveLength(20);
    expect(fake.payers.filter((p) => p.name.toLowerCase() === "unitedhealthcare")).toHaveLength(1);
  });
  it("detects and writes bucketed A/R aging with 0_30_days..over_120_days, total_balance, claim_count and financial_class", async () => {
    const csv = [
      "as_of_date,payer_name,financial_class,0_30_days,31_60_days,61_90_days,91_120_days,over_120_days,total_balance,claim_count",
      "2026-11-30,Medicare Part B,Medicare,14375.00,0.00,520.00,450.00,445.00,15790.00,34",
      "2026-11-30,UnitedHealthcare,Commercial,37065.00,380.00,585.00,0.00,295.00,38325.00,29",
    ].join("\n");
    const rows = csv.split("\n").map((l) => l.split(","));
    expect(detectSpreadsheetType(rows)).toBe("ar_aging");
    const mapped = mapColumns(rows, "ar_aging");
    expect(mapped.missing).toEqual([]);
    expect(recognizedHeaders(rows[0]!)).toEqual(rows[0]);

    const fake = ingestionDb(
      { id: "file-ar", original_name: "ar_aging_by_payer.csv", detected_type: null, bytes: strToU8(csv) },
      { payers: [{ id: "payer-med", name: "Medicare Part B" }, { id: "payer-uhc", name: "UnitedHealthcare" }] },
    );
    const out = await processFile(fake.db, "file-ar", true);
    expect(out).toEqual({ status: "parsed", rows: 10, type: "ar_aging" });
    expect(fake.arUpserted).toHaveLength(10);
    expect(fake.arUpserted.filter((r) => r["payer_id"] === "payer-uhc").map((r) => [r["bucket"], r["balance"]])).toEqual([
      ["0-30", 37065],
      ["31-60", 380],
      ["61-90", 585],
      ["91-120", 0],
      ["120+", 295],
    ]);
  });
  it("detects and writes payer_fee_schedules.xlsx with contracted_allowed, financial_class, description and effective_to", async () => {
    const rows = [
      ["payer_name", "financial_class", "cpt_hcpcs", "description", "contracted_allowed", "effective_from", "effective_to"],
      ["Medicare Part B", "Medicare", "92557", "Comprehensive audiometry", "36.50", "2025-01-01", "2026-12-31"],
      ["UnitedHealthcare", "Commercial", "92567", "Tympanometry", "14.20", "2025-01-01", "2026-12-31"],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "FeeSchedules");
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    const parsedRows = readSpreadsheet(bytes);
    expect(detectSpreadsheetType(parsedRows)).toBe("fee_schedule");
    expect(mapColumns(parsedRows, "fee_schedule").missing).toEqual([]);
    expect(recognizedHeaders(parsedRows[0]!)).toEqual(rows[0]);

    const fake = ingestionDb(
      { id: "file-fee", original_name: "payer_fee_schedules.xlsx", detected_type: null, bytes },
      { payers: [{ id: "payer-med", name: "Medicare Part B" }, { id: "payer-uhc", name: "UnitedHealthcare" }] },
    );
    const out = await processFile(fake.db, "file-fee", true);
    expect(out).toEqual({ status: "parsed", rows: 2, type: "fee_schedule" });
    expect(fake.feesInserted).toEqual([
      expect.objectContaining({ payer_id: "payer-med", cpt: "92557", rate: 36.5 }),
      expect.objectContaining({ payer_id: "payer-uhc", cpt: "92567", rate: 14.2 }),
    ]);
  });
});