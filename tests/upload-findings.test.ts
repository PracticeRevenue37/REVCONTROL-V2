import { describe, expect, it } from "vitest";
import { zipSync, strToU8, Zip, ZipDeflate } from "fflate";
import {
  detectSpreadsheetType,
  mapColumns,
  recognizedHeaders,
  agingBucket,
} from "@/backend/fns/parse-file.server";
import { readUploadArchive } from "@/lib/upload-archive";
import { inspectUpload } from "@/lib/file-security";
import { uploadNameKey, practiceMismatch } from "@/lib/upload-checks";
import { MAX_UPLOAD_BYTES as browserLimit } from "@/lib/constants";

const cases: [string, string][] = [
  [
    "charge_detail",
    "Claim #,Patient Acct #,Patient Name,Patient DOB,Primary Insurance,Member ID,Rendering Provider,Rendering NPI,Date of Service,Post Date,CPT Code,Modifier 1,Units,Diagnosis Code 1,Charge Amount",
  ],
  [
    "payment_detail",
    "Payment Date,Check/EFT #,Payer,Claim #,Patient Acct #,Date of Service,CPT Code,Modifier 1,Units,Charge Amount,Allowed Amount,Payment Amount,Patient Responsibility,Adjustment Amount,Adjustment Reason Code",
  ],
  [
    "charge_detail",
    "claim_id,patient_account,patient_name,patient_dob,payer,member_id,rendering_provider,rendering_npi,date_of_service,post_date,cpt,modifier,units,icd10,charge",
  ],
  [
    "denial_report",
    "remit_date,payer,claim_id,patient_account,patient_name,date_of_service,rendering_provider,cpt,modifier,units,charge,denial_code,denial_reason,work_status",
  ],
  ["fee_schedule", "payer,payer_id,cpt,description,modifier,allowed_amount,effective_date"],
  [
    "ar_aging",
    "claim_id,patient_account,patient_name,payer,date_of_service,submit_date,balance,days_outstanding,aging_bucket,last_status",
  ],
  ["staff_roster", "name,role,credentials,npi,taxonomy,specialty,start_date,status,email"],
];
describe("Upload findings", () => {
  it("requires confirmation when required evidence and mapped columns are equally strong", () => {
    expect(detectSpreadsheetType([["Claim #", "Line #", "Paid", "CARC"]])).toBeNull();
  });
  it("does not misclassify incomplete charge data as frequency just because units match", () => {
    expect(
      detectSpreadsheetType([
        ["Claim #", "Patient Acct #", "Rendering NPI", "CPT", "Units", "Charge"],
      ]),
    ).toBeNull();
  });
  it("rejects an archive missing its end directory", () => {
    const z = zipSync({ "a.csv": strToU8("a,b\n1,2") });
    expect(() => readUploadArchive(z.slice(0, centralAt(z)))).toThrow("ZIP_INVALID");
  });
  it("rejects CRC corruption before a member can be imported", () => {
    const z = zipSync({ "a.csv": strToU8("a,b\n1,2") }, { level: 0 });
    z[35] ^= 1;
    const members = readUploadArchive(z);
    expect(() => members[0].read?.()).toThrow("ZIP_SIZE_MISMATCH");
  });
  it("rejects out-of-bounds local payloads", () => {
    const z = zipSync({ "a.csv": strToU8("a,b\n1,2") });
    new DataView(z.buffer).setUint32(centralAt(z) + 42, z.length - 5, true);
    expect(() => readUploadArchive(z)).toThrow("ZIP_INVALID");
  });
  it("advertises the same 50 MiB limit as content validation", () =>
    expect(browserLimit).toBe(52428800));
  it.each(cases)("detects sample %s headers", (type, header) => {
    expect(detectSpreadsheetType([header.split(",")])).toBe(type);
    expect(detectSpreadsheetType([header.replaceAll("_", " ").split(",")])).toBe(type);
  });
  it("maps common PM-system exports without relying on filenames", () => {
    const headers = [
      "Encounter Number",
      "Patient Account Number",
      "Service From Date",
      "Rendering Provider NPI",
      "Insurance Carrier",
      "HCPCS Code",
      "Billed Amount",
      "Modifier 1",
    ];
    expect(detectSpreadsheetType([headers])).toBe("charge_detail");
    expect(mapColumns([headers], "charge_detail").map.modifiers).toBe(7);
  });
  it("recognizes two-column roster and retains fallback for incomplete claims", () => {
    expect(detectSpreadsheetType([["first_name", "last_name"]])).toBe("staff_roster");
    expect(detectSpreadsheetType([["claim_id", "cpt", "modifier"]])).toBeNull();
    expect(recognizedHeaders(["claim_id", "cpt", "mystery"])).toEqual(["claim_id", "cpt"]);
  });
  it("maps long-form aging boundaries without inventing balances", () => {
    expect([30, 31, 60, 61, 90, 91, 120, 121].map((d) => agingBucket("", String(d)))).toEqual([
      "0-30",
      "31-60",
      "31-60",
      "61-90",
      "61-90",
      "91-120",
      "91-120",
      "120+",
    ]);
    expect(agingBucket("121+", "")).toBe("120+");
    expect(agingBucket("unknown", "")).toBeNull();
  });
  it("finds browser-copy suffix duplicates and keeps distinct filenames distinct", () => {
    expect(uploadNameKey("fee_schedule_bluecross (1).csv")).toBe(
      uploadNameKey("fee_schedule_bluecross.csv"),
    );
    expect(uploadNameKey("staff_roster (2).csv")).toBe(uploadNameKey("staff_roster.csv"));
    expect(uploadNameKey("fee_schedule_medicare.csv")).not.toBe(
      uploadNameKey("fee_schedule_bluecross.csv"),
    );
  });
  it("warns for foreign billing/provider NPIs, not a matching practice", () => {
    expect(practiceMismatch("1234567893", ["1111111111"], ["9999999999"], [])).toBe(true);
    expect(practiceMismatch("1234567893", ["1111111111"], [], ["2222222222"])).toBe(true);
    expect(practiceMismatch("1234567893", ["1111111111"], ["1234567893"], ["1111111111"])).toBe(
      false,
    );
  });
  const isa =
    "ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *260101*1200*^*00501*000000001*0*P*:~";
  const edi837 = `${isa}GS*HC*S*R*20260101*1200*1*X*005010X222A1~ST*837*1~SE*2*1~GE*1*1~IEA*1*000000001~`;
  const edi835 = `${isa}ST*835*1~SE*2*1~IEA*1*000000001~`;
  const csv = "claim_id,cpt,charge\n1,99213,100\n";
  const centralAt = (z: Uint8Array) => {
    const v = new DataView(z.buffer);
    for (let i = 0; i < z.length - 4; i++) if (v.getUint32(i, true) === 0x02014b50) return i;
    return -1;
  };
  it("extracts 837P, 835 and CSV members; README fails the content check and is skipped", () => {
    const members = readUploadArchive(
      zipSync({
        "claims_837P.txt": strToU8(edi837),
        "remittance_835.txt": strToU8(edi835),
        "charges.csv": strToU8(csv),
        "ar_aging.csv": strToU8(csv),
        "README.txt": strToU8("Synthetic"),
        "folder/": new Uint8Array(),
        ".DS_Store": strToU8("x"),
      }),
    );
    expect(members.map((m) => m.name)).toEqual([
      "claims_837P.txt",
      "remittance_835.txt",
      "charges.csv",
      "ar_aging.csv",
      "README.txt",
      ".DS_Store",
    ]);
    expect(members.slice(0, 4).map((m) => inspectUpload(m.read!()))).toEqual([
      "837P",
      "835",
      "CSV",
      "CSV",
    ]);
    expect(() => inspectUpload(members[4].read!())).toThrow();
    expect(members[5].status).toBe("ignored: hidden");
  });
  it("reads streamed ZIPs (data descriptors), as made by Windows/Mac tools", () => {
    const parts: Uint8Array[] = [];
    const z = new Zip((_e, d) => parts.push(d));
    const f = new ZipDeflate("a.csv");
    z.add(f);
    f.push(strToU8(csv), true);
    z.end();
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      all.set(p, o);
      o += p.length;
    }
    expect(inspectUpload(readUploadArchive(all)[0].read!())).toBe("CSV");
  });
  it("rejects traversal, >100 files, >500 MB, zip bombs and passwords; skips nested ZIPs", () => {
    expect(() => readUploadArchive(zipSync({ "../claims.csv": strToU8(csv) }))).toThrow(
      "ZIP_PATH_REJECTED",
    );
    expect(() =>
      readUploadArchive(
        zipSync(
          Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`${i}.csv`, strToU8(csv)])),
        ),
      ),
    ).toThrow("ZIP_TOO_MANY_MEMBERS");
    expect(() =>
      readUploadArchive(
        zipSync(
          Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`${i}.csv`, strToU8(csv)])),
        ),
      ),
    ).not.toThrow();
    expect(() =>
      readUploadArchive(zipSync({ "bomb.csv": new Uint8Array(10 * 1024 * 1024) })),
    ).toThrow("ZIP_RATIO_REJECTED");
    const big = zipSync({ "a.csv": strToU8(csv) }, { level: 0 });
    new DataView(big.buffer).setUint32(centralAt(big) + 24, 500 * 1024 * 1024 + 1, true);
    expect(() => readUploadArchive(big)).toThrow("ZIP_EXPANDED_SIZE_REJECTED");
    const locked = zipSync({ "a.csv": strToU8(csv) });
    new DataView(locked.buffer).setUint16(centralAt(locked) + 8, 1, true);
    expect(() => readUploadArchive(locked)).toThrow("ZIP_ENCRYPTED");
    expect(
      readUploadArchive(
        zipSync({ "inner.zip": zipSync({ "a.csv": strToU8(csv) }), "a.csv": strToU8(csv) }),
      )[0].status,
    ).toMatch(/nested/);
  });
});
