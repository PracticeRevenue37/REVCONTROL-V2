import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import * as XLSX from "xlsx";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CLAIM_LEVEL_SUMMARY_MESSAGE, chargeRowsToClaims, compareClaimSubmissions, detectSpreadsheetType,
  excelErrorMessage, isClaimLevelSummary, isIgnoredPatientHeader, isTotalHeader, isTotalLabel,
  mapColumns, parseCasCodes, parseDate, paymentRowsToRecords, parse837P, processFile,
  providerNameKeys, readSpreadsheet, recognizedHeaders, resolveClaimVersions,
} from "@/backend/fns/parse-file.server";
import { parseReferenceDatasetRows } from "@/backend/fns/refresh-reference.server";
import { readFileSync } from "node:fs";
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
    existingLines?: {
      id: string;
      claim_id: string;
      line_no: number;
      cpt: string;
      charge: number;
      claims: { claim_number: string; payer_id: string | null };
    }[];
    injectPayerRaceOnce?: { name: string; existingId: string };
  } = {},
) {
  const payers = [...(opts.payers ?? [])];
  const providers = [...(opts.providers ?? [{ id: "prov-1", npi: "1111111111", full_name: "Dr. James Carter" }])];
  const existingLines = opts.existingLines ?? [];
  let racePending = opts.injectPayerRaceOnce ?? null;
  const claimsUpserted: Record<string, unknown>[] = [];
  const linesUpserted: Record<string, unknown>[] = [];
  const remitsUpserted: Record<string, unknown>[] = [];
  const denialsUpserted: Record<string, unknown>[] = [];
  const arUpserted: Record<string, unknown>[] = [];
  const feesInserted: Record<string, unknown>[] = [];
  const fileUpdates: Record<string, unknown>[] = [];
  const storedClaims = new Map<string, { claim_number: string; payer_id: string | null }>();
  const storedLines = [...existingLines];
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
              data: chunk.map((c, idx) => {
                const id = `claim-${claimsUpserted.length - chunk.length + idx + 1}`;
                storedClaims.set(id, {
                  claim_number: String(c["claim_number"] ?? ""),
                  payer_id: (c["payer_id"] as string | null) ?? null,
                });
                return { id, claim_number: c["claim_number"], dos: c["dos"] };
              }),
              error: null,
            };
          }
          return { data: [], error: null };
        }
        if (table === "claim_lines") {
          if (action === "upsert") {
            const chunk = payload as Record<string, unknown>[];
            linesUpserted.push(...chunk);
            for (const l of chunk) {
              if (l["id"]) continue;
              const claimId = String(l["claim_id"] ?? "");
              const cl = storedClaims.get(claimId);
              if (!cl) continue;
              storedLines.push({
                id: `line-${storedLines.length + 1}`,
                claim_id: claimId,
                line_no: Number(l["line_no"]),
                cpt: String(l["cpt"] ?? ""),
                charge: Number(l["charge"] ?? 0),
                claims: cl,
              });
            }
          }
          if (action === "select") return { data: rangeStart > 0 ? [] : storedLines, error: null };
          return { data: null, error: null };
        }
        if (table === "remits") {
          if (action === "upsert") remitsUpserted.push(...(payload as Record<string, unknown>[]));
          if (action === "select") return { data: [], error: null };
          return { data: null, error: null };
        }
        if (table === "denials") {
          if (action === "upsert") denialsUpserted.push(...(payload as Record<string, unknown>[]));
          if (action === "select") return { data: [], error: null };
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
        is() { return q; },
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
    remitsUpserted,
    denialsUpserted,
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
  it("rejects renamed ZIPs, damaged Excel, macros, external links, DDE, OLE and encryption with exact reasons", () => {
    expect(() => readSpreadsheet(zipSync({ "a.csv": strToU8("a,b\n1,2") }))).toThrow("EXCEL_CONTENT_REJECTED");
    const base = {
      "[Content_Types].xml": strToU8("<Types/>"), "xl/workbook.xml": strToU8("<workbook/>"),
      "xl/worksheets/sheet1.xml": strToU8("<worksheet/>"),
    };
    const cases: [Record<string, Uint8Array>, string, string, RegExp][] = [
      [{ "xl/vbaProject.bin": strToU8("macro") }, "test.xlsx", "EXCEL_MACRO_REJECTED", /macro/i],
      [{}, "test.xlsm", "EXCEL_MACRO_REJECTED", /macro/i],
      [{ "[Content_Types].xml": strToU8('<Types><Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/></Types>') }, "test.xlsx", "EXCEL_MACRO_REJECTED", /macro/i],
      [{ "xl/externalLinks/externalLink1.xml": strToU8("<externalLink/>") }, "test.xlsx", "EXCEL_EXTERNAL_LINK_REJECTED", /external link/i],
      [{ "_rels/.rels": strToU8('<Relationship TargetMode="External"/>') }, "test.xlsx", "EXCEL_EXTERNAL_LINK_REJECTED", /external link/i],
      [{ "_rels/.rels": strToU8('<Relationship TargetMode="&#69;xternal"/>') }, "test.xlsx", "EXCEL_EXTERNAL_LINK_REJECTED", /external link/i],
      [{ "xl/worksheets/sheet1.xml": strToU8("<worksheet><sheetData><row r='1'><c r='A1'><f>WEBSERVICE(\"https://example.com\")</f></c></row></sheetData></worksheet>") }, "test.xlsx", "EXCEL_EXTERNAL_LINK_REJECTED", /external link/i],
      [{ "xl/worksheets/sheet1.xml": strToU8("<worksheet><sheetData><row r='1'><c r='A1'><f>[1]Sheet1!A1</f></c></row></sheetData></worksheet>") }, "test.xlsx", "EXCEL_EXTERNAL_LINK_REJECTED", /external link/i],
      [{ "xl/worksheets/sheet1.xml": strToU8("<worksheet><ddeLink/></worksheet>") }, "test.xlsx", "EXCEL_DDE_REJECTED", /DDE/i],
      [{ "xl/worksheets/sheet1.xml": strToU8("<worksheet><sheetData><row r='1'><c r='A1'><f>cmd|'/C calc'!A0</f></c></row></sheetData></worksheet>") }, "test.xlsx", "EXCEL_DDE_REJECTED", /DDE/i],
      [{ "xl/embeddings/oleObject1.bin": strToU8("ole") }, "test.xlsx", "EXCEL_OLE_REJECTED", /OLE|ActiveX/i],
      [{ "xl/worksheets/sheet1.xml": strToU8("<worksheet><oleObjects><oleObject/></oleObjects></worksheet>") }, "test.xlsx", "EXCEL_OLE_REJECTED", /OLE|ActiveX/i],
      [{ "xl/workbook.xml": strToU8("<!DOCTYPE foo><workbook/>") }, "test.xlsx", "EXCEL_XML_UNSAFE", /XML/i],
    ];
    for (const [extra, fname, code, pattern] of cases) {
      let thrown: unknown;
      try { readSpreadsheet(zipSync({ ...base, ...extra }), fname); } catch (e) { thrown = e; }
      expect((thrown as Error)?.message).toBe(code);
      const msg = excelErrorMessage(thrown);
      expect(msg).toMatch(pattern);
      expect(msg).toContain("Save as CSV");
    }
    // Encrypted OLE2 .xlsx container (D0 CF 11 E0 ... + UTF-16LE EncryptionInfo)
    const encHeader = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const encBody = strToU8("E\x00n\x00c\x00r\x00y\x00p\x00t\x00i\x00o\x00n\x00I\x00n\x00f\x00o\x00");
    const encrypted = new Uint8Array(encHeader.length + encBody.length);
    encrypted.set(encHeader, 0);
    encrypted.set(encBody, encHeader.length);
    expect(() => readSpreadsheet(encrypted, "protected.xlsx")).toThrow("EXCEL_ENCRYPTED");
    expect(excelErrorMessage(new Error("EXCEL_ENCRYPTED"))).toMatch(/encrypted.*Save as CSV/i);
    // Legacy binary .xls (OLE2 without encryption or VBA)
    expect(() => readSpreadsheet(encHeader, "legacy.xls")).toThrow("EXCEL_LEGACY_FORMAT");
    expect(excelErrorMessage(new Error("EXCEL_LEGACY_FORMAT"))).toMatch(/\.xls.*Save as CSV/i);
    // Empty file and corrupt ZIP
    expect(() => readSpreadsheet(new Uint8Array(), "empty.xlsx")).toThrow("EXCEL_SIZE_REJECTED");
    expect(() => readSpreadsheet(strToU8("PK\x03\x04broken"))).toThrow();
  });
  it("accepts case-insensitive Sheet1.xml, cached plain formulas without evaluating, defined names, merged cells, styles and title rows", async () => {
    const pmWorkbook = zipSync({
      "[Content_Types].xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/Sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        `</Types>`,
      ),
      "_rels/.rels": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/Sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`,
      ),
      "xl/styles.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>`,
      ),
      "xl/workbook.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets>` +
        `<definedNames><definedName name="_xlnm.Print_Area">Report!$A$1:$C$6</definedName></definedNames>` +
        `</workbook>`,
      ),
      "xl/worksheets/Sheet1.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>` +
        `<row r="1"><c r="A1" t="inlineStr"><is><t>SAMPLE-TEST PM Export</t></is></c></row>` +
        `<row r="2"><c r="A2" t="inlineStr"><is><t>Run Date</t></is></c><c r="B2" t="inlineStr"><is><t>2026-11-30</t></is></c><c r="C2" t="inlineStr"><is><t>All Payers</t></is></c></row>` +
        `<row r="3"><c r="A3" t="inlineStr"><is><t>Payer</t></is></c><c r="B3" t="inlineStr"><is><t>CPT</t></is></c><c r="C3" t="inlineStr"><is><t>Allowed Amount</t></is></c></row>` +
        `<row r="4"><c r="A4" t="inlineStr"><is><t>SAMPLE-TEST Payer</t></is></c><c r="B4" t="inlineStr"><is><t>99213</t></is></c><c r="C4"><v>85.5</v></c></row>` +
        `<row r="5"><c r="A5" t="inlineStr"><is><t>Total</t></is></c><c r="B5"><f>1+1</f><v>999</v></c><c r="C5"><f>SUM(C4:C4)</f></c></row>` +
        `</sheetData><mergeCells count="1"><mergeCell ref="A1:C1"/></mergeCells></worksheet>`,
      ),
    });
    const rows = readSpreadsheet(pmWorkbook, "361.03 - Payments at Claim Level.xlsx");
    expect(rows[2]).toEqual(["Payer", "CPT", "Allowed Amount"]);
    // Cached value (999) is read verbatim without evaluating 1+1; uncached formula reads as empty string.
    expect(rows[4]).toEqual(["Total", "999", ""]);
    expect(detectSpreadsheetType(rows)).toBe("fee_schedule");
    // Title/filter rows above an unrecognized table header still pick the real header row for mapping.
    const titledWb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      titledWb,
      XLSX.utils.aoa_to_sheet([
        ["SAMPLE-TEST Custom Report"],
        ["Run Date", "2026-11-30", "Filter: All"],
        ["Col One", "Col Two", "Col Three", "Col Four", "Col Five"],
        ["a", "b", "c", "d", "e"],
      ]),
      "Report",
    );
    const titledFake = uploadDb("custom-titled.xlsx", new Uint8Array(XLSX.write(titledWb, { type: "array", bookType: "xlsx" })));
    expect((await processFile(titledFake.db, "parent")).status).toBe("needs_mapping");
    expect((titledFake.updates.at(-1)?.["error"] as { headers?: string[] } | undefined)?.headers).toEqual([
      "Col One", "Col Two", "Col Three", "Col Four", "Col Five",
    ]);
    // processFile surfaces exact reason + Save as CSV on a rejected macro workbook
    const macroBytes = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "xl/workbook.xml": strToU8("<workbook/>"),
      "xl/worksheets/Sheet1.xml": strToU8("<worksheet/>"),
      "xl/vbaProject.bin": strToU8("macro"),
    });
    const fake = uploadDb("macro-report.xlsx", macroBytes);
    expect((await processFile(fake.db, "parent")).status).toBe("failed");
    const errMsg = (fake.updates.at(-1)?.["error"] as { message?: string } | undefined)?.message ?? "";
    expect(errMsg).toMatch(/macro/i);
    expect(errMsg).toContain("Save as CSV");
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
  it("auto-detects and parses eClinicalWorks service-line (CPT-level) charge and payment exports", async () => {
    process.env["PHI_SALT"] ??= "synthetic-test-phi-salt-for-unit-tests-only";
    const chargeRows = [
      [
        "Facility", "Facility POS", "Rendering Provider Name", "Rendering Provider NPI",
        "Patient Name", "Patient Acct No", "Claim No", "Claim Date", "Service Date",
        "Primary Payer Name", "CPT Code", "Modifier 1", "Diagnosis Code 1", "Units", "Billed Charges",
      ],
      [
        "SAMPLE-TEST Clinic", "11", "Dr. Sample Provider", "1234567893",
        "SAMPLE-TEST Patient", "ACCT-1001", "ECW-CLM-1", "2026-10-03", "2026-10-01",
        "Aetna", "99213", "25", "I10", "1", "165.00",
      ],
    ];
    expect(detectSpreadsheetType(chargeRows)).toBe("charge_detail");
    expect(isClaimLevelSummary(chargeRows)).toBe(false);
    const chargeMap = mapColumns(chargeRows, "charge_detail");
    expect(chargeMap.missing).toEqual(["line_no"]);
    expect(chargeMap.map).toMatchObject({
      pos: 1, provider_name: 2, rendering_npi: 3, patient_account: 5,
      claim_number: 6, claim_created: 7, dos: 8, payer: 9, cpt: 10, charge: 14,
    });

    const chargeWb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(chargeWb, XLSX.utils.aoa_to_sheet(chargeRows), "page");
    const chargeBytes = new Uint8Array(XLSX.write(chargeWb, { type: "array", bookType: "xlsx" }));
    const chargeFake = ingestionDb(
      { id: "file-ecw-chg", original_name: "ecw-service-line-charges.xlsx", detected_type: null, bytes: chargeBytes },
      { payers: [{ id: "payer-aetna", name: "Aetna" }] },
    );
    expect(await processFile(chargeFake.db, "file-ecw-chg", true)).toEqual({
      status: "parsed", rows: 1, type: "charge_detail",
    });
    expect(chargeFake.linesUpserted).toEqual([
      expect.objectContaining({ cpt: "99213", charge: 165 }),
    ]);

    const paymentRows = [
      [
        "Facility", "Service Date", "Payment Check Date", "Rendering Provider Name",
        "Patient Acct No", "Payer Name", "Payment Check No", "Claim No", "CPT Code",
        "Payer Payment", "Patient Payment", "Contractual Adjustment", "CAS Code", "Denial Amount",
      ],
      [
        "SAMPLE-TEST Clinic", "2026-10-01", "2026-10-20", "Dr. Sample Provider",
        "ACCT-1001", "Aetna", "CHK-9001", "ECW-CLM-1", "99213",
        "110.00", "20.00", "35.00", "45", "0.00",
      ],
    ];
    expect(detectSpreadsheetType(paymentRows)).toBe("payment_detail");
    expect(isClaimLevelSummary(paymentRows)).toBe(false);
    const payMap = mapColumns(paymentRows, "payment_detail");
    expect(payMap.missing).toEqual(["line_no"]);
    expect(payMap.map).toMatchObject({
      check_date: 2, payer: 5, check_number: 6, claim_number: 7, cpt: 8,
      paid: 9, patient_resp: 10, contractual_adj: 11, carc: 12,
    });
    const payRecs = paymentRowsToRecords(paymentRows.slice(1), payMap.map, 1, []);
    expect(payRecs[0]).toMatchObject({
      claim_number: "ECW-CLM-1", cpt: "99213", paid: 110, patient_resp: 20,
      check_date: "2026-10-20", check_number: "CHK-9001", carcs: ["45"],
    });
    expect(parseCasCodes("CO-45; CO-97")).toEqual({ group: "CO", carcs: ["45", "97"] });
    expect(parseCasCodes("PR-96")).toEqual({ group: "PR", carcs: ["96"] });
  });
  it("auto-detects and parses eClinicalWorks service-line denials and A/R aging by payer", async () => {
    // 1. eCW service-line denial export (including 36.22-style columns + CPT and CO-97 CAS Code)
    const denialRows = [
      [
        "Facility", "Claim Date", "Service Date", "Primary Payer Name",
        "Rendering Provider Name", "Patient Acct No", "Claim No", "CPT Code",
        "CAS Code", "Remark Code", "Billed Charges", "Payment",
        "Contractual Adjustment", "Denial Amount",
      ],
      [
        "SAMPLE-TEST Clinic", "2026-10-03", "2026-10-01", "Aetna",
        "Dr. Sample Provider", "ACCT-1001", "ECW-CLM-1", "99213",
        "CO-97", "N115", "165.00", "0.00", "0.00", "165.00",
      ],
    ];
    expect(detectSpreadsheetType(denialRows)).toBe("denial_report");
    expect(isClaimLevelSummary(denialRows)).toBe(false);
    const denialWb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(denialWb, XLSX.utils.aoa_to_sheet(denialRows), "Denials");
    const denialBytes = new Uint8Array(XLSX.write(denialWb, { type: "array", bookType: "xlsx" }));
    const denialFake = ingestionDb(
      { id: "file-ecw-den", original_name: "ecw-service-line-denials.xlsx", detected_type: null, bytes: denialBytes },
      {
        payers: [{ id: "payer-aetna", name: "Aetna" }],
        existingLines: [
          {
            id: "line-1",
            claim_id: "claim-1",
            line_no: 1,
            cpt: "99213",
            charge: 165,
            claims: { claim_number: "ECW-CLM-1", payer_id: "payer-aetna" },
          },
        ],
      },
    );
    expect(await processFile(denialFake.db, "file-ecw-den", true)).toEqual({
      status: "parsed", rows: 1, type: "denial_report",
    });
    expect(denialFake.denialsUpserted).toEqual([
      expect.objectContaining({
        claim_line_id: "line-1",
        group_code: "CO",
        carc: "97",
        rarc: ["N115"],
        category: "coding_bundling",
        denied_amount: 165,
      }),
    ]);

    // 2. eCW A/R Aging by Payer (wide 5-bucket with title row, spaced headers, blank/dash zeros, Grand Total)
    const arWideRows = [
      ["eClinicalWorks A/R Aging Summary by Payer"],
      ["Primary Payer Name", "Run Date", "0 - 30 Days", "31 - 60 Days", "61 - 90 Days", "91 - 120 Days", "121+ Days", "Total Insurance Balance"],
      ["Aetna", "2026-11-30", "$1,250.00", "400.00", "", "-", "310.50", "$1,960.50"],
      ["Grand Total", "2026-11-30", "$1,250.00", "400.00", "$0.00", "$0.00", "310.50", "$1,960.50"],
    ];
    expect(detectSpreadsheetType(arWideRows)).toBe("ar_aging");
    expect(isClaimLevelSummary(arWideRows)).toBe(false);
    const arWb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(arWb, XLSX.utils.aoa_to_sheet(arWideRows), "Aging");
    const arBytes = new Uint8Array(XLSX.write(arWb, { type: "array", bookType: "xlsx" }));
    const arFake = ingestionDb(
      { id: "file-ecw-ar", original_name: "ecw-ar-aging-by-payer.xlsx", detected_type: null, bytes: arBytes },
      { payers: [{ id: "payer-aetna", name: "Aetna" }] },
    );
    expect(await processFile(arFake.db, "file-ecw-ar", true)).toEqual({
      status: "parsed", rows: 5, type: "ar_aging",
    });
    expect(arFake.arUpserted.map((r) => [r["bucket"], r["balance"]])).toEqual([
      ["0-30", 1250],
      ["31-60", 400],
      ["61-90", 0],
      ["91-120", 0],
      ["120+", 310.5],
    ]);

    // 3. eCW A/R Aging by Payer (long claim-row format without CPT must NOT be rejected as claim-level summary)
    const arLongRows = [
      ["Claim No", "Primary Payer Name", "Run Date", "Insurance Balance", "Claim Age"],
      ["ECW-CLM-1", "Aetna", "2026-11-30", "165.00", "95"],
    ];
    expect(detectSpreadsheetType(arLongRows)).toBe("ar_aging");
    expect(isClaimLevelSummary(arLongRows)).toBe(false);
  });
  it("rejects claim-level eClinicalWorks summaries without CPT with the exact message and inserts no placeholder CPTs", async () => {
    const claimLevelCases: [string, string[][]][] = [
      [
        "361.02 - Billed Charges at Claim Level.xlsx",
        [
          ["Facility", "Facility POS", "Rendering Provider Name", "Patient Name", "Patient Acct No", "Claim No", "Claim Date", "Service Date", "Primary Payer Name", "Billed Charges"],
          ["SAMPLE-TEST Clinic", "11", "Dr. Sample Provider", "SAMPLE-TEST Patient", "ACCT-1", "CLM-1", "2026-10-03", "2026-10-01", "Aetna", "165.00"],
        ],
      ],
      [
        "361.03 - Payments at Claim Level.xlsx",
        [
          ["Facility", "Service Date", "Payment Date", "Payment Check Date", "Rendering Provider", "Patient Name", "Patient Acct No", "Payer Name", "Payment Check No", "Claim No", "Payment", "Payer Payment", "Patient Payment", "Contractual Adjustment"],
          ["SAMPLE-TEST Clinic", "2026-10-01", "2026-10-20", "2026-10-19", "Dr. Sample Provider", "SAMPLE-TEST Patient", "ACCT-1", "Aetna", "CHK-1", "CLM-1", "110.00", "90.00", "20.00", "55.00"],
        ],
      ],
      [
        "36.22 - Claim Level Denials.xlsx",
        [
          ["Facility", "Claim Date", "Service Date", "Payer Name", "Primary Payer Name", "Rendering Provider Name", "Claim No", "Group Code", "Reason Code", "CAS Code", "Remark Code", "Claim Charges", "Payment", "Contractual Adjustment", "Denial Amount"],
          ["SAMPLE-TEST Clinic", "2026-10-03", "2026-10-01", "Aetna", "Aetna", "Dr. Sample Provider", "CLM-1", "CO", "97", "CO-97", "N115", "165.00", "0.00", "0.00", "165.00"],
        ],
      ],
    ];
    for (const [name, rows] of claimLevelCases) {
      expect(detectSpreadsheetType(rows)).toBeNull();
      expect(isClaimLevelSummary(rows)).toBe(true);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "page");
      const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
      const fake = ingestionDb({ id: `file-${name}`, original_name: name, detected_type: null, bytes });
      const out = await processFile(fake.db, `file-${name}`, true);
      expect(out).toEqual({ status: "failed" });
      expect(fake.fileUpdates.at(-1)).toMatchObject({
        status: "failed",
        error: { code: "CLAIM_LEVEL_SUMMARY", message: CLAIM_LEVEL_SUMMARY_MESSAGE },
      });
      expect(fake.claimsUpserted).toEqual([]);
      expect(fake.linesUpserted).toEqual([]);
    }
    // A service-line charge file that HAS CPT (only missing NPI) must still go to needs_mapping, not claim-level rejection.
    const missingNpiRows = [
      ["Claim No", "Service Date", "Patient Acct No", "Primary Payer Name", "CPT Code", "Billed Charges"],
      ["CLM-2", "2026-10-01", "ACCT-2", "Aetna", "99213", "165.00"],
    ];
    expect(isClaimLevelSummary(missingNpiRows)).toBe(false);
  });

  it("parses eCW 371.05 Financial Analysis at CPT Level - Detail as charges + payments, matches provider by name, strips demographics, skips totals and voids", async () => {
    process.env["PHI_SALT"] ??= "synthetic-test-phi-salt-for-unit-tests-only";
    const rows37105 = [
      ["eClinicalWorks 371.05 Financial Analysis at CPT Level - Detail"],
      [
        "Claim No", "Service Date", "Start/End Date of Service", "Primary Payer", "Rendering Provider",
        "Patient Name", "Patient DOB", "Age", "Gender", "Race", "Ethnicity",
        "Address", "Home Phone", "Mobile Phone", "Subscriber No", "Patient Acct No",
        "CPT Code", "Modifier 1", "Modifier 2", "Modifier 3", "Modifier 4",
        "ICD1 Code", "ICD2 Code", "ICD3 Code", "ICD4 Code",
        "Billed Units", "Billed Charge", "Payer Payment", "Patient Payment",
        "Contractual Adjustment", "Payer Withheld", "Writeoff Adjustment", "Refund",
        "Fee Schedule Allowed Fee", "Payment Allowed", "Claim Status Code", "Claim Voided",
        "Total(Billed Charge)", "Total(Payer Payment)",
      ],
      [
        "ECW-37105-1", "10/01/2026", "10/01/2026 - 10/01/2026", "Aetna", "Carter, James, MD",
        "SYNTH-NAME-DO-NOT-STORE", "1980-05-12", "46", "F", "Other", "Not Hispanic",
        "123 Synthetic Ave", "555-0100", "555-0101", "SUB-999999", "ACCT-SYNTH-101",
        "99214", "25", "59", "", "",
        "E11.9", "I10", "Z79.899", "",
        "1", "220.00", "125.00", "25.00",
        "60.00", "5.00", "3.00", "2.00",
        "160.00", "150.00", "1", "N",
        "220.00", "125.00",
      ],
      [
        "ECW-37105-2", "", "10/05/2026 - 10/05/2026", "Aetna", "Dr. James Carter",
        "SYNTH-NAME-2", "1975-01-01", "51", "M", "White", "Non-Hispanic",
        "456 Synthetic Rd", "555-0102", "555-0103", "SUB-888888", "ACCT-SYNTH-102",
        "92557", "", "", "", "",
        "H90.3", "", "", "",
        "1", "150.00", "0.00", "0.00",
        "0.00", "0.00", "0.00", "0.00",
        "95.00", "0.00", "4", "No",
        "150.00", "0.00",
      ],
      [
        "ECW-37105-3", "10/08/2026", "10/08/2026 - 10/08/2026", "Aetna", "James Carter MD",
        "SYNTH-NAME-3", "1990-02-02", "36", "F", "Asian", "Non-Hispanic",
        "789 Synthetic Ln", "555-0104", "555-0105", "SUB-777777", "ACCT-SYNTH-103",
        "99213", "", "", "", "",
        "J06.9", "", "", "",
        "1", "130.00", "0.00", "0.00",
        "0.00", "0.00", "0.00", "0.00",
        "95.00", "", "", "N",
        "130.00", "0.00",
      ],
      [
        "ECW-37105-VOID", "10/09/2026", "10/09/2026 - 10/09/2026", "Aetna", "Carter, James",
        "SYNTH-VOID", "1985-03-03", "41", "M", "Other", "Other",
        "999 Void St", "555-0199", "555-0198", "SUB-000000", "ACCT-SYNTH-VOID",
        "99215", "", "", "", "",
        "I10", "", "", "",
        "1", "300.00", "0.00", "0.00",
        "0.00", "0.00", "0.00", "0.00",
        "200.00", "0.00", "", "Y",
        "300.00", "0.00",
      ],
      [
        "Grand Total", "", "", "", "",
        "", "", "", "", "", "",
        "", "", "", "", "",
        "", "", "", "", "",
        "", "", "", "",
        "4", "800.00", "125.00", "25.00",
        "60.00", "5.00", "3.00", "2.00",
        "550.00", "150.00", "", "",
        "800.00", "125.00",
      ],
    ];

    expect(detectSpreadsheetType(rows37105)).toBe("charge_payment");
    expect(isClaimLevelSummary(rows37105)).toBe(false);
    const mapped = mapColumns(rows37105, "charge_payment");
    expect(mapped.missing).toEqual(["line_no"]);
    // Total(...) columns and patient demographics are never mapped
    expect(Object.values(mapped.map)).not.toContain(5);  // Patient Name
    expect(Object.values(mapped.map)).not.toContain(6);  // Patient DOB
    expect(Object.values(mapped.map)).not.toContain(7);  // Age
    expect(Object.values(mapped.map)).not.toContain(8);  // Gender
    expect(Object.values(mapped.map)).not.toContain(9);  // Race
    expect(Object.values(mapped.map)).not.toContain(10); // Ethnicity
    expect(Object.values(mapped.map)).not.toContain(11); // Address
    expect(Object.values(mapped.map)).not.toContain(12); // Home Phone
    expect(Object.values(mapped.map)).not.toContain(13); // Mobile Phone
    expect(Object.values(mapped.map)).not.toContain(14); // Subscriber No
    expect(Object.values(mapped.map)).not.toContain(37); // Total(Billed Charge)
    expect(Object.values(mapped.map)).not.toContain(38); // Total(Payer Payment)
    expect(recognizedHeaders(rows37105[1]!)).not.toContain("Total(Billed Charge)");

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows37105), "FinancialAnalysis");
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    const fake = ingestionDb(
      { id: "file-ecw-37105", original_name: "371.05 Financial Analysis at CPT Level - Detail.xlsx", detected_type: null, bytes },
      {
        payers: [{ id: "payer-aetna", name: "Aetna" }],
        providers: [{ id: "prov-1", npi: "1111111111", full_name: "Dr. James Carter" }],
      },
    );
    expect(await processFile(fake.db, "file-ecw-37105", true)).toEqual({
      status: "parsed", rows: 3, type: "charge_payment",
    });
    expect(fake.fileUpdates.at(-1)).toMatchObject({ status: "parsed", error: null });

    // 3 non-voided claims written; demographics never stored; Patient Acct No hashed only
    expect(fake.claimsUpserted).toHaveLength(3);
    for (const c of fake.claimsUpserted) {
      expect(c["provider_id"]).toBe("prov-1");
      expect(c["patient_name_enc"]).toBeNull();
      expect(c["patient_account_enc"]).toBeNull();
      expect(String(c["patient_hash"])).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify(c)).not.toContain("SYNTH-NAME");
      expect(JSON.stringify(c)).not.toContain("ACCT-SYNTH");
      expect(JSON.stringify(c)).not.toContain("SUB-999999");
    }
    expect(fake.claimsUpserted.map((c) => [c["claim_number"], c["dos"]])).toEqual([
      ["ECW-37105-1", "2026-10-01"],
      ["ECW-37105-2", "2026-10-05"],
      ["ECW-37105-3", "2026-10-08"],
    ]);
    expect(fake.linesUpserted[0]).toMatchObject({
      cpt: "99214", modifiers: ["25", "59"], icd10: ["E119", "I10", "Z79899"], units: 1, charge: 220,
    });

    // 2 remits (paid line + denied line; unpaid open line skipped; voided line skipped)
    expect(fake.remitsUpserted).toHaveLength(2);
    expect(fake.remitsUpserted[0]).toMatchObject({
      billed: 220, allowed: 150, paid: 125, patient_resp: 25, claim_status_code: "1",
      adjustments: [
        { group: "CO", carc: "45", amount: 60 },
        { group: "OA", carc: "", kind: "payer_withheld", amount: 5 },
        { group: "OA", carc: "", kind: "writeoff_adjustment", amount: 3 },
        { group: "OA", carc: "", kind: "refund", amount: 2 },
        { group: "INFO", carc: "", kind: "fee_schedule_allowed", amount: 160 },
      ],
    });
    expect(fake.denialsUpserted).toHaveLength(1);
    expect(fake.denialsUpserted[0]).toMatchObject({ denied_amount: 150 });
  });

  it("parses eCW 371.02 Charges at CPT Level without NPI, matches provider by name, strips demographics, skips totals", async () => {
    process.env["PHI_SALT"] ??= "synthetic-test-phi-salt-for-unit-tests-only";
    const rows37102 = [
      [
        "Claim No", "Service Date", "Primary Payer Name", "Rendering Provider Name",
        "Patient", "Patient DOB", "Age", "Gender", "Race", "Ethnicity", "Patient Address",
        "Work Phone", "Subscriber No", "Patient Acct No",
        "CPT Code", "Modifier 1", "Modifier 2", "Modifier 3", "Modifier 4",
        "ICD1 Code", "ICD2 Code", "ICD3 Code", "ICD4 Code",
        "Units", "Billed Charges", "Total(Units)", "Total(Billed Charges)",
      ],
      [
        "ECW-37102-1", "2026-10-12", "UnitedHealthcare", "Shah, Priya, Au.D.",
        "SYNTH-PATIENT-X", "1968-09-09", "58", "F", "Asian", "Non-Hispanic", "12 Main St",
        "555-0200", "SUB-111111", "ACCT-37102-1",
        "92557", "LT", "", "", "",
        "H90.5", "H91.90", "", "",
        "2", "180.00", "2", "180.00",
      ],
      [
        "Subtotal", "", "", "",
        "", "", "", "", "", "", "",
        "", "", "",
        "", "", "", "", "",
        "", "", "", "",
        "2", "180.00", "2", "180.00",
      ],
      [
        "Total", "", "", "",
        "", "", "", "", "", "", "",
        "", "", "",
        "", "", "", "", "",
        "", "", "", "",
        "2", "180.00", "2", "180.00",
      ],
    ];
    expect(detectSpreadsheetType(rows37102)).toBe("charge_detail");
    expect(isClaimLevelSummary(rows37102)).toBe(false);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows37102), "Charges");
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    const fake = ingestionDb(
      { id: "file-ecw-37102", original_name: "371.02 Charges at CPT Level.xlsx", detected_type: null, bytes },
      {
        payers: [{ id: "payer-uhc", name: "UnitedHealthcare" }],
        providers: [{ id: "prov-priya", npi: "2222222222", full_name: "Priya Shah, AuD" }],
      },
    );
    expect(await processFile(fake.db, "file-ecw-37102", true)).toEqual({
      status: "parsed", rows: 1, type: "charge_detail",
    });
    expect(fake.fileUpdates.at(-1)).toMatchObject({ status: "parsed", error: null });
    expect(fake.claimsUpserted[0]).toMatchObject({
      claim_number: "ECW-37102-1",
      provider_id: "prov-priya",
      patient_name_enc: null,
      patient_account_enc: null,
    });
    expect(String(fake.claimsUpserted[0]?.["patient_hash"])).toMatch(/^[a-f0-9]{64}$/);
    expect(fake.linesUpserted[0]).toMatchObject({
      cpt: "92557", modifiers: ["LT"], icd10: ["H905", "H9190"], units: 2, charge: 180,
    });

    // Also works when Patient Acct No column is omitted completely
    const noAcctRows = [
      ["Claim No", "Service Date", "Primary Payer Name", "Rendering Provider Name", "CPT Code", "ICD1 Code", "Units", "Billed Charges"],
      ["ECW-37102-2", "2026-10-13", "UnitedHealthcare", "Shah, Priya", "92567", "H90.5", "1", "65.00"],
    ];
    expect(detectSpreadsheetType(noAcctRows)).toBe("charge_detail");
    expect(chargeRowsToClaims(noAcctRows.slice(1), mapColumns(noAcctRows, "charge_detail").map, 1, [])[0]).toMatchObject({
      claim_number: "ECW-37102-2",
      acct: "",
      patient_name: "",
      patient_key: "claim:ECW-37102-2",
    });
  });

  it("parses eCW 31.09 Payer Claim Aging rolled up by payer, ignores patient Age/demographics, skips Total(...) columns and subtotals", async () => {
    const rows3109 = [
      ["eClinicalWorks 31.09 Payer Claim Aging"],
      [
        "Payer Name", "Patient Name", "Patient DOB", "Age", "Gender", "Address", "Phone Number", "Subscriber No",
        "Claim No", "Service Date", "Aging Days", "Current", "31-60", "61-90", "91-120", "> 120", "Balance", "Total(Balance)",
      ],
      [
        "Aetna", "SYNTH-P1", "1972-04-04", "54", "F", "1 Oak St", "555-0301", "SUB-A1",
        "CLM-AR-1", "2026-11-15", "15", "200.00", "0.00", "0.00", "0.00", "0.00", "200.00", "200.00",
      ],
      [
        "Aetna", "SYNTH-P2", "1960-06-06", "66", "M", "2 Pine St", "555-0302", "SUB-A2",
        "CLM-AR-2", "2026-08-25", "97", "0.00", "0.00", "0.00", "350.50", "0.00", "350.50", "350.50",
      ],
      [
        "", "SYNTH-P3", "1955-07-07", "71", "F", "3 Elm St", "555-0303", "SUB-A3",
        "CLM-AR-3", "2026-06-01", "182", "", "", "", "", "125.25", "125.25", "125.25",
      ],
      // Per-payer subtotal row (blank Claim No / Service Date / Aging Days) must not double-count
      [
        "Aetna", "", "", "", "", "", "", "",
        "", "", "", "200.00", "0.00", "0.00", "350.50", "125.25", "675.75", "675.75",
      ],
      [
        "Aetna Total", "", "", "", "", "", "", "",
        "", "", "", "200.00", "0.00", "0.00", "350.50", "125.25", "675.75", "675.75",
      ],
      // Real payer name starting with "Total" must be preserved
      [
        "Total Health Plan", "SYNTH-P4", "1981-08-08", "45", "M", "4 Maple St", "555-0304", "SUB-T1",
        "CLM-AR-4", "2026-10-15", "46", "0.00", "410.00", "0.00", "0.00", "0.00", "410.00", "410.00",
      ],
      [
        "Grand Total", "", "", "", "", "", "", "",
        "", "", "", "200.00", "410.00", "0.00", "350.50", "125.25", "1085.75", "1085.75",
      ],
    ];

    expect(detectSpreadsheetType(rows3109)).toBe("ar_aging");
    expect(isClaimLevelSummary(rows3109)).toBe(false);
    const mapped = mapColumns(rows3109, "ar_aging");
    expect(mapped.map.days_outstanding).toBe(10); // Aging Days, NOT patient Age (col 3)
    expect(Object.values(mapped.map)).not.toContain(3);  // patient Age
    expect(Object.values(mapped.map)).not.toContain(17); // Total(Balance)

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows3109), "PayerAging");
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    const fake = ingestionDb(
      { id: "file-ecw-3109", original_name: "31.09 Payer Claim Aging.xlsx", detected_type: null, bytes },
      { payers: [{ id: "payer-aetna", name: "Aetna" }, { id: "payer-total", name: "Total Health Plan" }] },
    );
    expect(await processFile(fake.db, "file-ecw-3109", true)).toEqual({
      status: "parsed", rows: 10, type: "ar_aging",
    });
    expect(fake.fileUpdates.at(-1)).toMatchObject({ status: "parsed", error: null });
    const byPayer = (pid: string) =>
      fake.arUpserted.filter((r) => r["payer_id"] === pid).map((r) => [r["bucket"], r["balance"]]);
    expect(byPayer("payer-aetna")).toEqual([
      ["0-30", 200],
      ["31-60", 0],
      ["61-90", 0],
      ["91-120", 350.5],
      ["120+", 125.25],
    ]);
    expect(byPayer("payer-total")).toEqual([
      ["0-30", 0],
      ["31-60", 410],
      ["61-90", 0],
      ["91-120", 0],
      ["120+", 0],
    ]);
  });

  it("normalizes provider names safely across formats and guards ambiguous names, totals, dates and demographics", async () => {
    expect(providerNameKeys("Dr. James Carter")).toEqual(["james carter"]);
    expect(providerNameKeys("Carter, James, MD")).toEqual(["james carter"]);
    expect(providerNameKeys("Carter, James A., DO")).toEqual(["james a carter", "james carter"]);
    expect(providerNameKeys("Priya Shah, Au.D., CCC-A")).toEqual(["priya shah"]);
    expect(isTotalHeader("Total(Billed Charge)")).toBe(true);
    expect(isTotalHeader("Total (Units)")).toBe(true);
    expect(isTotalHeader("Total Balance")).toBe(false);
    expect(isTotalLabel("Grand Total")).toBe(true);
    expect(isTotalLabel("Aetna - Total")).toBe(true);
    expect(isTotalLabel("Total Health Plan")).toBe(false);
    expect(isIgnoredPatientHeader("Patient DOB")).toBe(true);
    expect(isIgnoredPatientHeader("Age")).toBe(true);
    expect(isIgnoredPatientHeader("Subscriber No")).toBe(true);
    expect(isIgnoredPatientHeader("Patient Acct No")).toBe(false);
    expect(parseDate("10/01/2026 - 10/05/2026")).toBe("2026-10-01");
    expect(parseDate("2026-10-01 - 2026-10-05")).toBe("2026-10-01");

    // Ambiguous provider match ("James Carter" when both "James A. Carter" and "James B. Carter" exist) must stay unmatched
    process.env["PHI_SALT"] ??= "synthetic-test-phi-salt-for-unit-tests-only";
    const ambigRows = [
      ["Claim No", "Service Date", "Primary Payer Name", "Rendering Provider Name", "CPT Code", "Billed Charges"],
      ["CLM-AMB-1", "2026-10-14", "Aetna", "Carter, James", "99213", "120.00"],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ambigRows), "Sheet1");
    const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
    const fake = ingestionDb(
      { id: "file-ambig", original_name: "ambig.xlsx", detected_type: null, bytes },
      {
        payers: [{ id: "payer-aetna", name: "Aetna" }],
        providers: [
          { id: "prov-a", npi: "1111111111", full_name: "Dr. James A. Carter" },
          { id: "prov-b", npi: "2222222222", full_name: "Dr. James B. Carter" },
        ],
      },
    );
    await processFile(fake.db, "file-ambig", true);
    expect(fake.claimsUpserted[0]?.["provider_id"]).toBeNull();
    expect(fake.fileUpdates.at(-1)?.["error"]).toMatchObject({
      unmatched_providers: [{ npi: "", name: "Carter, James", rows: 1 }],
    });
  });

  it("supports 837P resubmissions, frequency-7 replacements and frequency-8 voids within a file without double-counting", async () => {
    process.env["PHI_SALT"] ??= "synthetic-test-phi-salt-for-unit-tests-only";
    const isa =
      "ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*RECEIVER       *260115*1200*^*00501*000000182*0*P*:~";
    const body = [
      "ST*837*0001*005010X222A1",
      "BHT*0019*00*BATCHV1*20260115*1200*CH",
      "HL*1**20*1",
      "NM1*85*2*SYNTHETIC FAMILY*****XX*1234567893",
      // Claim 1 original (rejected) then resubmitted (CLM05-3 = 1) with corrected charge
      "HL*2*1*22*0",
      "SBR*P*18*******CI",
      "NM1*IL*1*DOE*JANE****MI*MEM001",
      "DMG*D8*19850101*F",
      "NM1*PR*2*AETNA*****PI*AET",
      "CLM*CLM-RESUB-01*120.00***11:B:1*Y*A*Y*Y",
      "HI*ABK:J069",
      "NM1*82*1*CARTER*JAMES****XX*1111111111",
      "LX*1",
      "SV1*HC:99213*120.00*UN*1***1",
      "DTP*472*D8*20260105",
      "CLM*CLM-RESUB-01*145.00***11:B:1*Y*A*Y*Y",
      "HI*ABK:J069",
      "NM1*82*1*CARTER*JAMES****XX*1111111111",
      "LX*1",
      "SV1*HC:99213*145.00*UN*1***1",
      "DTP*472*D8*20260105",
      // Claim 2 original (2 lines, $210) then frequency-7 replacement with REF*F8 (1 line, $185)
      "HL*3*1*22*0",
      "SBR*P*18*******CI",
      "NM1*IL*1*SMITH*JOHN****MI*MEM002",
      "DMG*D8*19790304*M",
      "NM1*PR*2*AETNA*****PI*AET",
      "CLM*CLM-REPL-02*210.00***11:B:1*Y*A*Y*Y",
      "HI*ABK:E119",
      "NM1*82*1*CARTER*JAMES****XX*1111111111",
      "LX*1",
      "SV1*HC:99214*175.00*UN*1***1",
      "DTP*472*D8*20260106",
      "LX*2",
      "SV1*HC:36415*35.00*UN*1***1",
      "DTP*472*D8*20260106",
      "CLM*CLM-REPL-02*185.00***11:B:7*Y*A*Y*Y",
      "REF*F8*PAYER-ICN-7702",
      "HI*ABK:E119",
      "NM1*82*1*CARTER*JAMES****XX*1111111111",
      "LX*1",
      "SV1*HC:99214*185.00*UN*1***1",
      "DTP*472*D8*20260106",
      // Claim 3 original then frequency-8 void with REF*F8
      "HL*4*1*22*0",
      "SBR*P*18*******CI",
      "NM1*IL*1*LEE*SAM****MI*MEM003",
      "DMG*D8*19900405*M",
      "NM1*PR*2*AETNA*****PI*AET",
      "CLM*CLM-VOID-03*95.00***11:B:1*Y*A*Y*Y",
      "HI*ABK:R519",
      "NM1*82*1*CARTER*JAMES****XX*1111111111",
      "LX*1",
      "SV1*HC:99212*95.00*UN*1***1",
      "DTP*472*D8*20260107",
      "CLM*CLM-VOID-03*95.00***11:B:8*Y*A*Y*Y",
      "REF*F8*PAYER-ICN-8803",
      "HI*ABK:R519",
      "NM1*82*1*CARTER*JAMES****XX*1111111111",
      "LX*1",
      "SV1*HC:99212*95.00*UN*1***1",
      "DTP*472*D8*20260107",
    ];
    const x12 = [isa, "GS*HC*SYNTH*RECV*20260115*1200*1*X*005010X222A1", ...body, `SE*${body.length + 1}*0001`, "GE*1*1", "IEA*1*000000182"]
      .map((s) => (s.endsWith("~") ? s : `${s}~`))
      .join("\n");

    const parsed = parse837P(x12);
    expect(parsed).toHaveLength(6);
    const repl = parsed.find((c) => c.claim_number === "CLM-REPL-02" && c.frequency_code === "7");
    expect(repl?.original_ref).toBe("PAYER-ICN-7702");
    const voided = parsed.find((c) => c.claim_number === "CLM-VOID-03" && c.frequency_code === "8");
    expect(voided?.original_ref).toBe("PAYER-ICN-8803");

    const resolved = resolveClaimVersions(parsed);
    expect(resolved).toHaveLength(3);
    expect(resolved.find((g) => g.claim_number === "CLM-RESUB-01")?.winner.lines[0]?.charge).toBe(145);
    expect(resolved.find((g) => g.claim_number === "CLM-RESUB-01")?.history).toHaveLength(1);
    expect(resolved.find((g) => g.claim_number === "CLM-REPL-02")?.winner.lines).toHaveLength(1);
    expect(resolved.find((g) => g.claim_number === "CLM-REPL-02")?.winner.lines[0]?.charge).toBe(185);
    expect(resolved.find((g) => g.claim_number === "CLM-VOID-03")?.voided).toBe(true);

    // Stateful mock DB verifying one active claim per claim_number, history preservation, and no double-count
    const activeClaims = new Map<string, Record<string, unknown>>();
    const activeLines = new Map<string, Record<string, unknown>>();
    const versions: Record<string, unknown>[] = [];
    const files = [
      { id: "f-jan", org_id: "org-1", uploaded_by: "u-1", storage_path: "t/f-jan", original_name: "837P_2026-01.837", detected_type: "837P", status: "parsing", batch_id: "b-1" },
      { id: "f-feb", org_id: "org-1", uploaded_by: "u-1", storage_path: "t/f-feb", original_name: "837P_2026-02.837", detected_type: "837P", status: "parsing", batch_id: "b-1" },
    ];
    const fileBytes: Record<string, Uint8Array> = {
      "t/f-jan": new TextEncoder().encode(x12),
      // Feb file replaces CLM-RESUB-01 (freq 7, new DOS, $160) and voids CLM-REPL-02 (freq 8)
      "t/f-feb": new TextEncoder().encode(
        [
          "ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*RECEIVER       *260215*1200*^*00501*000000183*0*P*:~",
          "GS*HC*SYNTH*RECV*20260215*1200*1*X*005010X222A1~",
          "ST*837*0001*005010X222A1~",
          "BHT*0019*00*BATCHV2*20260215*1200*CH~",
          "HL*1**20*1~",
          "NM1*85*2*SYNTHETIC FAMILY*****XX*1234567893~",
          "HL*2*1*22*0~",
          "SBR*P*18*******CI~",
          "NM1*IL*1*DOE*JANE****MI*MEM001~",
          "DMG*D8*19850101*F~",
          "NM1*PR*2*AETNA*****PI*AET~",
          "CLM*CLM-RESUB-01*160.00***11:B:7*Y*A*Y*Y~",
          "REF*F8*PAYER-ICN-9901~",
          "HI*ABK:J069~",
          "NM1*82*1*CARTER*JAMES****XX*1111111111~",
          "LX*1~",
          "SV1*HC:99214*160.00*UN*1***1~",
          "DTP*472*D8*20260106~",
          "HL*3*1*22*0~",
          "SBR*P*18*******CI~",
          "NM1*IL*1*SMITH*JOHN****MI*MEM002~",
          "DMG*D8*19790304*M~",
          "NM1*PR*2*AETNA*****PI*AET~",
          "CLM*CLM-REPL-02*185.00***11:B:8*Y*A*Y*Y~",
          "REF*F8*PAYER-ICN-7702~",
          "HI*ABK:E119~",
          "NM1*82*1*CARTER*JAMES****XX*1111111111~",
          "LX*1~",
          "SV1*HC:99214*185.00*UN*1***1~",
          "DTP*472*D8*20260106~",
          "SE*28*0001~",
          "GE*1*1~",
          "IEA*1*000000183~",
        ].join("\n"),
      ),
    };
    let seq = 0;
    const makeStatefulDb = () => {
      const db = {
        from(table: string) {
          let action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
          let payload: unknown = null;
          let isSingle = false;
          let rangeStart = 0;
          const eqs: Record<string, unknown> = {};
          const ins: Record<string, unknown[]> = {};
          const exec = () => {
            if (table === "files") {
              if (action === "update") return { data: null, error: null };
              const id = eqs["id"] as string | undefined;
              if (isSingle) return { data: files.find((f) => f.id === id) ?? files[0], error: null };
              return { data: rangeStart > 0 ? [] : files, error: null };
            }
            if (table === "organizations") return { data: { group_npi: "1234567893", pm_system: null }, error: null };
            if (table === "providers") return { data: [{ id: "prov-1", npi: "1111111111", full_name: "Dr. James Carter" }], error: null };
            if (table === "payers") return { data: [{ id: "payer-aet", name: "Aetna" }], error: null };
            if (table === "audit_log") return { data: null, error: null };
            if (table === "claim_versions") {
              if (action === "insert") {
                versions.push(...(payload as Record<string, unknown>[]));
                return { data: null, error: null };
              }
              return { data: rangeStart > 0 ? [] : [...versions], error: null };
            }
            if (table === "claims") {
              if (action === "select") return { data: rangeStart > 0 ? [] : [...activeClaims.values()], error: null };
              if (action === "upsert") {
                const chunk = payload as Record<string, unknown>[];
                const seen = new Set<string>();
                const ret: Record<string, unknown>[] = [];
                for (const row of chunk) {
                  const cn = String(row["claim_number"]);
                  if (seen.has(cn)) {
                    return { data: null, error: { code: "21000", message: "ON CONFLICT DO UPDATE command cannot affect row a second time" } };
                  }
                  seen.add(cn);
                  const id = `clm-${++seq}`;
                  const stored = { ...row, id };
                  activeClaims.set(id, stored);
                  ret.push({ id, claim_number: cn, dos: row["dos"] });
                }
                return { data: ret, error: null };
              }
              if (action === "update") {
                const id = String(eqs["id"]);
                const prev = activeClaims.get(id);
                if (prev) activeClaims.set(id, { ...prev, ...(payload as Record<string, unknown>), id });
                return { data: null, error: null };
              }
              if (action === "delete") {
                for (const id of (ins["id"] ?? []) as string[]) {
                  activeClaims.delete(id);
                  for (const [lk, lv] of activeLines) {
                    if (lv["claim_id"] === id) activeLines.delete(lk);
                  }
                }
                return { data: null, error: null };
              }
            }
            if (table === "claim_lines") {
              if (action === "upsert") {
                for (const row of payload as Record<string, unknown>[]) {
                  const k = `${row["claim_id"]}|${row["line_no"]}`;
                  const existing = activeLines.get(k);
                  activeLines.set(k, { ...row, id: existing?.["id"] ?? `ln-${++seq}` });
                }
                return { data: null, error: null };
              }
              if (action === "select") {
                const cidFilter = ins["claim_id"] as string[] | undefined;
                const list = [...activeLines.values()].filter((l) => !cidFilter || cidFilter.includes(String(l["claim_id"])));
                return { data: list, error: null };
              }
              if (action === "delete") {
                const delIds = new Set((ins["id"] ?? []) as string[]);
                for (const [lk, lv] of activeLines) if (delIds.has(String(lv["id"]))) activeLines.delete(lk);
                return { data: null, error: null };
              }
            }
            return { data: [], error: null };
          };
          const q = {
            select() { return q; },
            eq(col: string, val: unknown) { eqs[col] = val; return q; },
            in(col: string, vals: unknown[]) { ins[col] = vals; return q; },
            or() { return q; },
            is() { return q; },
            order() { return q; },
            range(from: number) { rangeStart = from; return q; },
            update(v: unknown) { action = "update"; payload = v; return q; },
            insert(v: unknown) { action = "insert"; payload = v; return q; },
            upsert(v: unknown) { action = "upsert"; payload = v; return q; },
            delete() { action = "delete"; return q; },
            single() { isSingle = true; return Promise.resolve(exec()); },
            then(onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
              return Promise.resolve(exec()).then(onFulfilled, onRejected);
            },
          };
          return q;
        },
        storage: {
          from() {
            return {
              async download(path: string) {
                const b = fileBytes[path];
                return { data: { arrayBuffer: async () => b!.buffer.slice(b!.byteOffset, b!.byteOffset + b!.byteLength) }, error: null };
              },
            };
          },
        },
        rpc(_fn: string, args?: Record<string, unknown>) {
          return Promise.resolve({ data: args?.["p_file"] ?? "f-jan", error: null });
        },
      };
      return db as unknown as SupabaseClient;
    };

    const db = makeStatefulDb();
    // 1. Parse Jan file: 2 active claims (CLM-RESUB-01 $145 + CLM-REPL-02 $185 = $330), CLM-VOID-03 voided, 2 lines
    const r1 = await processFile(db, "f-jan", true);
    expect(r1.status).toBe("parsed");
    expect(activeClaims.size).toBe(2);
    expect(activeLines.size).toBe(2);
    const janCharges = [...activeLines.values()].reduce((s, l) => s + Number(l["charge"]), 0);
    expect(janCharges).toBe(330);
    expect(versions.filter((v) => v["claim_number"] === "CLM-RESUB-01")).toHaveLength(1);
    expect(versions.filter((v) => v["claim_number"] === "CLM-REPL-02")).toHaveLength(1);
    expect(versions.filter((v) => v["claim_number"] === "CLM-VOID-03")).toHaveLength(2);

    // 2. Parse Feb file: CLM-RESUB-01 replaced (freq 7, DOS changed, $160), CLM-REPL-02 voided (freq 8)
    const r2 = await processFile(db, "f-feb", true);
    expect(r2.status).toBe("parsed");
    expect(activeClaims.size).toBe(1);
    expect(activeLines.size).toBe(1);
    const febClaim = [...activeClaims.values()][0]!;
    expect(febClaim["claim_number"]).toBe("CLM-RESUB-01");
    expect(febClaim["dos"]).toBe("2026-01-06");
    expect(febClaim["claim_frequency"]).toBe("7");
    expect(febClaim["original_ref_number"]).toBe("PAYER-ICN-9901");
    expect(febClaim["total_charge"]).toBe(160);

    // 3. Re-processing older Jan file out of order must NOT overwrite Feb replacement or resurrect voided claims
    const r3 = await processFile(db, "f-jan", true);
    expect(r3.status).toBe("parsed");
    expect(activeClaims.size).toBe(1);
    expect(activeLines.size).toBe(1);
    expect([...activeClaims.values()][0]?.["total_charge"]).toBe(160);
    expect(
      compareClaimSubmissions(
        { submitted_at: "2026-02-15T120000", frequency_code: "7" },
        { submitted_at: "2026-01-15T120000", frequency_code: "1" },
      ),
    ).toBeGreaterThan(0);
  });

  it("parses CMS CLFS and vaccine reference datasets and includes lab/vaccine codes 36415, 80053, 85025, 81002 and 90686", () => {
    const clfsCsv = [
      "2026 Clinical Diagnostic Laboratory Fee Schedule",
      "",
      "YEAR,HCPCS,MOD,EFF_DATE,INDICATOR,RATE,SHORTDESC",
      "2026,36415,,20260101,N,9.34,Coll venous bld venipuncture",
      "2026,80053,,20260101,N,10.56,Comprehen metabolic panel",
      "2026,85025,,20260101,N,7.77,Complete cbc w/auto diff wbc",
      "2026,81002,,20260101,N,3.48,Urinalysis nonauto w/o scope",
    ].join("\n");
    const clfsRows = parseReferenceDatasetRows("clfs", "PUF_CLFS_CY2026_Q4V1.csv", new TextEncoder().encode(clfsCsv));
    expect(clfsRows.map((r) => r["code"])).toEqual(["36415", "80053", "85025", "81002"]);
    expect(clfsRows.find((r) => r["code"] === "36415")?.["rate"]).toBe(9.34);

    const vaxCsv = [
      "code,short_desc,cvx_code,source,effective",
      "90686,Influenza split virus quadrivalent PF,150,CDC IIS CPT-CVX,2024-06-13",
      "90662,Influenza high-dose quadrivalent PF,197,CDC IIS CPT-CVX,2024-06-13",
    ].join("\n");
    const vaxRows = parseReferenceDatasetRows("vaccines", "vaccines_2026.csv", new TextEncoder().encode(vaxCsv));
    expect(vaxRows.map((r) => r["code"])).toEqual(["90686", "90662"]);

    // Verify proposed 0182 SQL carries all 5 flagged lab/vaccine codes and wires ref_clfs + ref_vaccines into data_quality_issues
    const sql0182 = readFileSync("docs/CLAIM_VERSIONS_AND_CLFS_VACCINES_PROPOSED_2026-12-01.sql", "utf8");
    for (const code of ["36415", "80053", "85025", "81002", "90686"]) {
      expect(sql0182).toContain(`'${code}'`);
    }
    expect(sql0182).toContain("NOT EXISTS (SELECT 1 FROM ref_clfs l WHERE l.code = upper(m.cpt))");
    expect(sql0182).toContain("NOT EXISTS (SELECT 1 FROM ref_vaccines v WHERE v.code = upper(m.cpt))");
  });

  it("lets 837P claim versioning win when monthly files are processed out of order and records replaced_by_newer instead of source_overlap", async () => {
    const make837P = (
      bhtDate: string,
      isaDate: string,
      claimBlocks: { no: string; freq: "1" | "7" | "8"; dos: string; charge: string; cpt?: string }[],
    ) => {
      const body: string[] = [
        "ST*837*0001*005010X222A1",
        `BHT*0019*00*BATCH*${bhtDate}*0800*CH`,
        "HL*1**20*1",
        "NM1*85*2*SYNTHETIC FAMILY*****XX*1234567893",
      ];
      claimBlocks.forEach((c, idx) => {
        body.push(
          `HL*${idx + 2}*1*22*0`,
          "SBR*P*18*******CI",
          `NM1*IL*1*DOE*PAT${idx}****MI*MEM00${idx}`,
          "DMG*D8*19850101*F",
          "NM1*PR*2*AETNA*****PI*60054",
          `CLM*${c.no}*${c.charge}***11:B:${c.freq}*Y*A*Y*Y`,
          "HI*ABK:J069",
          "NM1*82*1*CARTER*JAMES****XX*1111111111",
          "LX*1",
          `SV1*HC:${c.cpt ?? "99213"}*${c.charge}*UN*1***1`,
          `DTP*472*D8*${c.dos}`,
        );
      });
      return [
        `ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*RECEIVER       *${isaDate}*0800*^*00501*000000199*0*P*:`,
        `GS*HC*SYNTH*RECV*${bhtDate}*0800*1*X*005010X222A1`,
        ...body,
        `SE*${body.length + 1}*0001`,
        "GE*1*1",
        "IEA*1*000000199",
      ]
        .map((s) => `${s}~`)
        .join("\n");
    };

    // Jan: C1 ($100, freq 1), C2 ($110, freq 1), C3 ($120, freq 1)
    // Feb: C1 replaced ($150, freq 7), C2 replaced ($160, freq 7), C4 ($130, freq 1)
    // Mar: C2 replaced again ($200, freq 7), C5 ($140, freq 1)
    // Expected active regardless of processing order: C1=$150 (Feb), C2=$200 (Mar), C3=$120 (Jan), C4=$130 (Feb), C5=$140 (Mar) => 5 claims, 5 lines, $740
    const fileBytes: Record<string, Uint8Array> = {
      "t/jan": new TextEncoder().encode(
        make837P("20260101", "260101", [
          { no: "CLM-1", freq: "1", dos: "20251220", charge: "100.00" },
          { no: "CLM-2", freq: "1", dos: "20251221", charge: "110.00" },
          { no: "CLM-3", freq: "1", dos: "20251222", charge: "120.00" },
        ]),
      ),
      "t/feb": new TextEncoder().encode(
        make837P("20260201", "260201", [
          { no: "CLM-1", freq: "7", dos: "20251220", charge: "150.00" },
          { no: "CLM-2", freq: "7", dos: "20251221", charge: "160.00" },
          { no: "CLM-4", freq: "1", dos: "20260115", charge: "130.00" },
        ]),
      ),
      "t/mar": new TextEncoder().encode(
        make837P("20260301", "260301", [
          { no: "CLM-2", freq: "7", dos: "20251221", charge: "200.00" },
          { no: "CLM-5", freq: "1", dos: "20260215", charge: "140.00" },
        ]),
      ),
      "t/csv": new TextEncoder().encode(
        [
          "Claim Number,Date of Service,CPT,Charge,Payer,Rendering Provider NPI,Patient Account",
          "CLM-3,2025-12-22,99213,999.00,Aetna,1111111111,ACCT-3",
        ].join("\n"),
      ),
    };

    const runInOrder = async (order: string[]) => {
      const activeClaims = new Map<string, Record<string, unknown>>();
      const activeLines = new Map<string, Record<string, unknown>>();
      const versions: Record<string, unknown>[] = [];
      const files: Record<string, Record<string, unknown>> = {
        "f-jan": { id: "f-jan", org_id: "org-1", uploaded_by: "u-1", storage_path: "t/jan", original_name: "837P_2026-01.837", detected_type: "837P", status: "parsing", error: null, batch_id: "b-1" },
        "f-feb": { id: "f-feb", org_id: "org-1", uploaded_by: "u-1", storage_path: "t/feb", original_name: "837P_2026-02.837", detected_type: "837P", status: "parsing", error: null, batch_id: "b-1" },
        "f-mar": { id: "f-mar", org_id: "org-1", uploaded_by: "u-1", storage_path: "t/mar", original_name: "837P_2026-03.837", detected_type: "837P", status: "parsing", error: null, batch_id: "b-1" },
        "f-csv": { id: "f-csv", org_id: "org-1", uploaded_by: "u-1", storage_path: "t/csv", original_name: "charges_dup.csv", detected_type: null, status: "parsing", error: null, batch_id: "b-1" },
      };
      let seq = 0;
      const db = {
        from(table: string) {
          let action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
          let payload: unknown = null;
          let isSingle = false;
          let rangeStart = 0;
          const eqs: Record<string, unknown> = {};
          const ins: Record<string, unknown[]> = {};
          const exec = () => {
            if (table === "files") {
              const id = eqs["id"] as string | undefined;
              if (action === "update") {
                if (id && files[id]) Object.assign(files[id]!, payload as Record<string, unknown>);
                return { data: null, error: null };
              }
              if (isSingle) return { data: id ? files[id] ?? null : null, error: null };
              return { data: rangeStart > 0 ? [] : Object.values(files), error: null };
            }
            if (table === "organizations") return { data: { group_npi: "1234567893", pm_system: null }, error: null };
            if (table === "providers") return { data: [{ id: "prov-1", npi: "1111111111", full_name: "Dr. James Carter" }], error: null };
            if (table === "payers") return { data: [{ id: "payer-aet", name: "Aetna", payer_id_edi: "60054", payer_type: "commercial", standard_name: "Aetna", standard_confirmed: true, confirmed: true }], error: null };
            if (table === "audit_log" || table === "column_mappings") return { data: [], error: null };
            if (table === "claim_versions") {
              if (action === "insert") {
                versions.push(...(payload as Record<string, unknown>[]));
                return { data: null, error: null };
              }
              return { data: rangeStart > 0 ? [] : [...versions], error: null };
            }
            if (table === "claims") {
              if (action === "select") return { data: rangeStart > 0 ? [] : [...activeClaims.values()], error: null };
              if (action === "upsert") {
                const ret: Record<string, unknown>[] = [];
                for (const row of payload as Record<string, unknown>[]) {
                  const id = `clm-${++seq}`;
                  activeClaims.set(id, { ...row, id });
                  ret.push({ id, claim_number: row["claim_number"], dos: row["dos"] });
                }
                return { data: ret, error: null };
              }
              if (action === "update") {
                const id = String(eqs["id"]);
                const prev = activeClaims.get(id);
                if (prev) activeClaims.set(id, { ...prev, ...(payload as Record<string, unknown>), id });
                return { data: null, error: null };
              }
              if (action === "delete") {
                for (const id of (ins["id"] ?? []) as string[]) {
                  activeClaims.delete(id);
                  for (const [lk, lv] of activeLines) if (lv["claim_id"] === id) activeLines.delete(lk);
                }
                return { data: null, error: null };
              }
            }
            if (table === "claim_lines") {
              if (action === "upsert") {
                for (const row of payload as Record<string, unknown>[]) {
                  const k = `${row["claim_id"]}|${row["line_no"]}`;
                  const existing = activeLines.get(k);
                  activeLines.set(k, { ...row, id: existing?.["id"] ?? `ln-${++seq}` });
                }
                return { data: null, error: null };
              }
              if (action === "select") {
                const cidFilter = ins["claim_id"] as string[] | undefined;
                return { data: [...activeLines.values()].filter((l) => !cidFilter || cidFilter.includes(String(l["claim_id"]))), error: null };
              }
            }
            return { data: [], error: null };
          };
          const q = {
            select() { return q; },
            eq(col: string, val: unknown) { eqs[col] = val; return q; },
            in(col: string, vals: unknown[]) { ins[col] = vals; return q; },
            or() { return q; },
            is() { return q; },
            order() { return q; },
            limit() { return q; },
            range(from: number) { rangeStart = from; return q; },
            update(v: unknown) { action = "update"; payload = v; return q; },
            insert(v: unknown) { action = "insert"; payload = v; return q; },
            upsert(v: unknown) { action = "upsert"; payload = v; return q; },
            delete() { action = "delete"; return q; },
            single() { isSingle = true; return Promise.resolve(exec()); },
            maybeSingle() { isSingle = true; return Promise.resolve(exec()); },
            then(onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
              return Promise.resolve(exec()).then(onFulfilled, onRejected);
            },
          };
          return q;
        },
        storage: {
          from() {
            return {
              async download(path: string) {
                const b = fileBytes[path]!;
                return { data: { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }, error: null };
              },
            };
          },
        },
        rpc(_fn: string, args?: Record<string, unknown>) {
          return Promise.resolve({ data: args?.["p_file"] ?? "f-jan", error: null });
        },
      } as unknown as SupabaseClient;

      for (const id of order) {
        const res = await processFile(db, id, true);
        expect(res.status).toBe("parsed");
      }
      const byNo = Object.fromEntries(
        [...activeClaims.values()].map((c) => [String(c["claim_number"]), Number(c["total_charge"])]),
      );
      const totalCharge = [...activeLines.values()].reduce((s, l) => s + Number(l["charge"]), 0);
      return { activeClaims, activeLines, totalCharge, byNo, files };
    };

    // Out-of-order: Mar -> Jan -> Feb -> CSV duplicate
    const outOfOrder = await runInOrder(["f-mar", "f-jan", "f-feb", "f-csv"]);
    expect(outOfOrder.activeClaims.size).toBe(5);
    expect(outOfOrder.activeLines.size).toBe(5);
    expect(outOfOrder.totalCharge).toBe(740);
    expect(outOfOrder.byNo).toEqual({
      "CLM-1": 150,
      "CLM-2": 200,
      "CLM-3": 120,
      "CLM-4": 130,
      "CLM-5": 140,
    });

    // No 837P file gets a bogus "same data / ignored" source_overlap from another 837P
    for (const id of ["f-jan", "f-feb", "f-mar"]) {
      const err = outOfOrder.files[id]?.["error"] as Record<string, unknown> | null;
      expect(err?.["source_overlap"]).toBeUndefined();
    }
    // Older 837P files get exact replaced_by_newer counts pointing to the newer 837P files
    expect((outOfOrder.files["f-jan"]?.["error"] as Record<string, unknown>)?.["replaced_by_newer"]).toEqual([
      { file: "837P_2026-02.837", count: 1 },
      { file: "837P_2026-03.837", count: 1 },
    ]);
    expect((outOfOrder.files["f-feb"]?.["error"] as Record<string, unknown>)?.["replaced_by_newer"]).toEqual([
      { file: "837P_2026-03.837", count: 1 },
    ]);
    expect((outOfOrder.files["f-mar"]?.["error"] as Record<string, unknown> | null)?.["replaced_by_newer"]).toBeUndefined();

    // CSV overlapping an 837P still triggers source_overlap and never overwrites X12 ($120 stays, not $999)
    expect((outOfOrder.files["f-csv"]?.["error"] as Record<string, unknown>)?.["source_overlap"]).toEqual([
      { other: "837P_2026-01.837", chosen: "837P_2026-01.837" },
    ]);

    // Chronological order: Jan -> Feb -> Mar produces identical active claims & totals
    const inOrder = await runInOrder(["f-jan", "f-feb", "f-mar"]);
    expect(inOrder.activeClaims.size).toBe(5);
    expect(inOrder.activeLines.size).toBe(5);
    expect(inOrder.totalCharge).toBe(740);
    expect(inOrder.byNo).toEqual(outOfOrder.byNo);
    expect((inOrder.files["f-jan"]?.["error"] as Record<string, unknown>)?.["replaced_by_newer"]).toEqual([
      { file: "837P_2026-02.837", count: 2 },
    ]);
    expect((inOrder.files["f-feb"]?.["error"] as Record<string, unknown>)?.["replaced_by_newer"]).toEqual([
      { file: "837P_2026-03.837", count: 1 },
    ]);
  });
});