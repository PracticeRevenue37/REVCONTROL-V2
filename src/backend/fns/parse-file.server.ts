// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { UPLOAD_TEMPLATES, isExampleRow } from "@/lib/upload-templates";
import { renderingProvidersFromSegments } from "@/lib/npi-registry";
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
import { inspectUpload, MAX_UPLOAD_BYTES } from "@/lib/file-security";
import { isLeieReference } from "@/lib/reference-upload";
import { readUploadArchive, ZIP_ERROR_TEXT } from "@/lib/upload-archive";
import { activeUpload, practiceMismatch, uploadContentHash } from "@/lib/upload-checks";
import { chooseUploadSource, type UploadSource } from "@/lib/upload-source";
import {
  inferPayerTypeFromName,
  matchStandardPayer,
  normalizeFinancialClass,
  normalizePayerId,
} from "@/lib/payer-matching";
import { currentKeyId, encryptWithCurrent } from "./_shared/phi-keys.server";
import { isSupplementalUpload, parseAcknowledgements, rejectionReason, SUPPLEMENTAL_DISABLED_CODE, SUPPLEMENTAL_DISABLED_MESSAGE, PATIENT_AR_CREDITS_CODE, type AcknowledgementRecord } from "@/lib/supplemental-audit";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: parse-file                          (PRD 7, 15)
// Reads an uploaded file from Storage and writes the canonical tables.
//
//   Formats : CSV / TXT, Excel (XLSX/XLS), X12 835 and 837P, ZIP of any of these
//   Types   : charge_detail, 837P      -> claims, claim_lines, payers
//             payment_detail, 835      -> remits, denials (+ allowed/paid/CARC on claim_lines)
//             denial_report            -> denials
//             ar_aging                 -> ar_snapshots
//             fee_schedule             -> fee_schedules
//             staff_roster             -> staff_roster (exclusion screening)
//             cpt_frequency            -> cpt_frequency (E/M quick screen)
//   Status  : parsing -> parsed | needs_mapping | failed   (files.status)
//
// Browser call after register_file():  supabase.functions.invoke('parse-file', { body: { file_id } })
// Secrets: PHI_KEY (base64, 32 bytes, AES-256-GCM) and PHI_SALT (patient_hash salt).
// Logs never contain file contents or patient identifiers (PRD 18.3).
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";

type RowError = { row: number; reason: string };
type Mapping = Record<string, number>;
type FileRow = {
  deleted_at?: string | null;
  status?: string | null;
  intake_purpose?: string;
  id: string;
  org_id: string;
  uploaded_by: string | null;
  storage_path: string;
  detected_type: string | null;
  original_name: string;
  parent_file_id: string | null;
  batch_id?: string | null;
};

// ---------------------------------------------------------------------
// 1. Readers: CSV, spreadsheet, ZIP
// ---------------------------------------------------------------------
/** RFC 4180 CSV parser (quotes, escaped quotes, CRLF, newlines inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Plain-language reasons for each Excel rejection code (no cell values or PHI). */
export const EXCEL_ERROR_TEXT: Record<string, string> = {
  EXCEL_SIZE_REJECTED:
    "This Excel file is empty or larger than 50 MB. Split the report or use Save as CSV and upload again.",
  EXCEL_MACRO_REJECTED:
    "This Excel file contains macros (.xlsm or VBA), which are not allowed. Use Save as CSV (or save as a macro-free .xlsx) and upload again.",
  EXCEL_EXTERNAL_LINK_REJECTED:
    "This Excel file contains external links, which are not allowed. Remove external links or use Save as CSV and upload again.",
  EXCEL_DDE_REJECTED:
    "This Excel file contains DDE or external command formulas, which are not allowed. Use Save as CSV and upload again.",
  EXCEL_OLE_REJECTED:
    "This Excel file contains embedded OLE objects or ActiveX controls, which are not allowed. Use Save as CSV and upload again.",
  EXCEL_ENCRYPTED:
    "This Excel file is password-protected or encrypted. Remove the password or use Save as CSV and upload again.",
  EXCEL_XML_UNSAFE:
    "This Excel file contains disallowed XML declarations (DOCTYPE/ENTITY). Re-export it or use Save as CSV and upload again.",
  EXCEL_LEGACY_FORMAT:
    "This file uses the older binary .xls format, which cannot be safely inspected. Save it as .xlsx or use Save as CSV and upload again.",
  EXCEL_CONTENT_REJECTED:
    "This file is not a valid .xlsx workbook or is damaged. Re-export it or use Save as CSV and upload again.",
  ZIP_ENCRYPTED:
    "This Excel file is password-protected or encrypted. Remove the password or use Save as CSV and upload again.",
  ZIP_SIZE_REJECTED:
    "This Excel file is empty or larger than 50 MB. Split the report or use Save as CSV and upload again.",
  ZIP_TOO_MANY_MEMBERS:
    "This Excel workbook has too many internal parts (over 100). Use Save as CSV and upload again.",
  ZIP_EXPANDED_SIZE_REJECTED:
    "This Excel workbook unpacks to more than 500 MB. Split the report or use Save as CSV and upload again.",
  ZIP_RATIO_REJECTED:
    "This Excel workbook has an unsafe compression ratio (over 100:1). Re-save the file or use Save as CSV and upload again.",
  ZIP_PATH_REJECTED:
    "This Excel workbook contains an unsafe internal file path. Re-export it or use Save as CSV and upload again.",
};

export function excelErrorMessage(err: unknown): string {
  const code = err instanceof Error ? err.message : "";
  return EXCEL_ERROR_TEXT[code] ?? EXCEL_ERROR_TEXT["EXCEL_CONTENT_REJECTED"]!;
}

const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isOle2 = (b: Uint8Array) =>
  b.length >= 8 &&
  b[0] === 0xd0 &&
  b[1] === 0xcf &&
  b[2] === 0x11 &&
  b[3] === 0xe0 &&
  b[4] === 0xa1 &&
  b[5] === 0xb1 &&
  b[6] === 0x1a &&
  b[7] === 0xe1;
const isXlsx = (name: string, b: Uint8Array) =>
  /\.xls[xm]?$/i.test(name) || (isZip(b) && /\.xls/i.test(name));

function hasBinaryMarker(bytes: Uint8Array, marker: string): boolean {
  const ascii = new TextDecoder("latin1").decode(bytes);
  if (ascii.includes(marker)) return true;
  const utf16 = marker.split("").join("\x00");
  return ascii.includes(utf16);
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'");
}

function assertSafeFormulaBody(rawBody: string) {
  const body = decodeXmlEntities(rawBody).trim();
  if (!body) return;
  if (
    /\|[^!]{1,200}!/.test(body) ||
    /\b(?:EXEC|CALL|REGISTER\.ID|CMD|POWERSHELL|MSHTA)\s*\(/i.test(body)
  )
    throw new Error("EXCEL_DDE_REJECTED");
  if (
    /\b(?:WEBSERVICE|RTD|SQL\.REQUEST|IMPORTXML|IMPORTDATA|IMPORTRANGE|IMPORTHTML|FILTERXML)\s*\(/i.test(
      body,
    ) ||
    /\[[^\]]+\.(?:xlsx?|xlsm|xlsb|csv|ods)\]/i.test(body) ||
    /\[\d+\][^!\s]+!/.test(body) ||
    /(?:https?|ftp|file):\/\/|\\\\[^\\\s]+\\/i.test(body)
  )
    throw new Error("EXCEL_EXTERNAL_LINK_REJECTED");
}

/** First worksheet of an Excel file as rows of strings (cached formula values only; never evaluates). */
export function readSpreadsheet(bytes: Uint8Array, filename = ""): string[][] {
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) throw new Error("EXCEL_SIZE_REJECTED");
  if (/\.xlsm$/i.test(filename)) throw new Error("EXCEL_MACRO_REJECTED");
  if (isOle2(bytes)) {
    if (hasBinaryMarker(bytes, "EncryptionInfo") || hasBinaryMarker(bytes, "EncryptedPackage"))
      throw new Error("EXCEL_ENCRYPTED");
    if (hasBinaryMarker(bytes, "_VBA_PROJECT_CUR") || hasBinaryMarker(bytes, "VBA_PROJECT"))
      throw new Error("EXCEL_MACRO_REJECTED");
    throw new Error("EXCEL_LEGACY_FORMAT");
  }
  if (isZip(bytes)) {
    // Office relationship files include _rels/.rels, which ordinary upload ZIPs hide.
    const members = readUploadArchive(bytes, true);
    const lowerNames = members.map((m) => m.name.toLowerCase());
    if (
      lowerNames.some(
        (n) =>
          n === "encryptioninfo" ||
          n === "encryptedpackage" ||
          n.endsWith("/encryptioninfo") ||
          n.endsWith("/encryptedpackage"),
      )
    )
      throw new Error("EXCEL_ENCRYPTED");
    if (
      !lowerNames.includes("[content_types].xml") ||
      !lowerNames.includes("xl/workbook.xml") ||
      !lowerNames.some((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n))
    )
      throw new Error("EXCEL_CONTENT_REJECTED");
    for (const member of members) {
      if (member.status || !member.read) throw new Error("EXCEL_CONTENT_REJECTED");
      if (/(?:^|\/)(?:vba|macrosheet|dialogsheet)|vbaProject|vbaData/i.test(member.name))
        throw new Error("EXCEL_MACRO_REJECTED");
      if (/(?:^|\/)externalLinks(?:\/|$)/i.test(member.name))
        throw new Error("EXCEL_EXTERNAL_LINK_REJECTED");
      if (
        /(?:^|\/)(?:embeddings|activeX)(?:\/|$)|\.(?:bin|exe|dll|js|vbs|ole|ocx|scr|bat|ps1)$/i.test(
          member.name,
        )
      )
        throw new Error("EXCEL_OLE_REJECTED");
      const content = decode(member.read());
      if (/<!DOCTYPE|<!ENTITY/i.test(content)) throw new Error("EXCEL_XML_UNSAFE");
      if (
        /<Override\b[^>]*ContentType\s*=\s*["'][^"']*macroEnabled/i.test(content) ||
        /<\s*(?:\w+:)?(?:macrosheet|dialogsheet)\b/i.test(content)
      )
        throw new Error("EXCEL_MACRO_REJECTED");
      if (/<\s*(?:\w+:)?(?:ddeLink|ddeItems|ddeService)\b/i.test(content))
        throw new Error("EXCEL_DDE_REJECTED");
      if (/<\s*(?:\w+:)?(?:oleObjects|oleObject|oleLink|controlPr|activeX)\b/i.test(content))
        throw new Error("EXCEL_OLE_REJECTED");
      if (
        /TargetMode\s*=\s*["'](?!Internal["'])/i.test(content) ||
        /<\s*(?:\w+:)?(?:externalReferences|externalReference|externalBook|externalLink)\b/i.test(
          content,
        )
      )
        throw new Error("EXCEL_EXTERNAL_LINK_REJECTED");
      for (const m of content.matchAll(
        /<\s*(?:\w+:)?(?:f|definedName)\b[^>]*>([\s\S]*?)<\/\s*(?:\w+:)?(?:f|definedName)\s*>/gi,
      )) {
        assertSafeFormulaBody(m[1] ?? "");
      }
    }
  } else {
    try {
      inspectUpload(bytes);
    } catch (e) {
      if ((e as Error).message === "FILE_SIZE_REJECTED") throw new Error("EXCEL_SIZE_REJECTED");
      throw new Error("EXCEL_CONTENT_REJECTED");
    }
  }
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, { type: "array", cellDates: true, cellFormula: false });
  } catch {
    throw new Error("EXCEL_CONTENT_REJECTED");
  }
  const first = wb.SheetNames[0];
  const ws = first ? wb.Sheets[first] : undefined;
  if (!ws) throw new Error("EXCEL_CONTENT_REJECTED");
  return (
    XLSX.utils.sheet_to_json(ws, {
      header: 1,
      raw: false,
      dateNF: "yyyy-mm-dd",
      defval: "",
    }) as unknown[][]
  ).map((r) => r.map((c) => String(c ?? "")));
}
const decode = (b: Uint8Array) => new TextDecoder().decode(b).replace(/^\uFEFF/, "");

// ---------------------------------------------------------------------
// 2. X12 (835 remittance, 837P professional claim)
// ---------------------------------------------------------------------
export type X12Segment = string[];

/** Split an X12 interchange into segments using the delimiters declared in ISA. */
export function tokenizeX12(text: string): { segments: X12Segment[]; component: string } {
  const t = text.replace(/^\uFEFF/, "").trimStart();
  if (!t.startsWith("ISA")) throw new Error("Not an X12 file");
  const elem = t[3];
  const component = t[104];
  let term = t[105];
  if (term === "\r" || term === "\n") term = t[105] === "\r" && t[106] === "\n" ? "\r\n" : term;
  const segments = t
    .split(term)
    .map((s) => s.replace(/[\r\n]/g, "").trim())
    .filter(Boolean)
    .map((s) => s.split(elem));
  return { segments, component };
}

export function x12Type(text: string): "835" | "837P" | "999" | "277CA" | null {
  if (!text.trimStart().startsWith("ISA")) return null;
  const st = text.match(/ST.(835|837|999|277)/);
  if (!st) return null;
  return st[1] === "835" ? "835" : st[1] === "999" ? "999" : st[1] === "277" && /005010X214/.test(text) ? "277CA" : st[1] === "837" ? "837P" : null;
}

const x12Date = (v?: string) =>
  v && /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : null;
const round2 = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
};
const num = (v?: string) => {
  if (v === undefined || v === "") return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? round2(n) : null;
};

export type PaymentRecord = {
  posting_date?: string | null;
  posted_by_name?: string | null;
  posting_reason?: string | null;
  remitted_modifiers?: string[];
  clp_index?: number;
  cas_adjustments?: { group: string; carc: string; amount: number; kind?: string }[];
  adjustment_amount?: number | null;
  row: number;
  claim_number: string;
  line_no: number | null;
  cpt: string | null;
  payer: string | null;
  payer_id_edi?: string | null;
  financial_class?: string | null;
  billed: number | null;
  allowed: number | null;
  paid: number | null;
  patient_resp: number | null;
  group: string | null;
  carcs: string[];
  pr_carcs: string[];
  rarc: string[];
  status: string | null;
  check_date: string | null;
  check_number: string | null;
};

/** 835: one PaymentRecord per service line (SVC). */
export function parse835(text: string): PaymentRecord[] {
  const { segments, component } = tokenizeX12(text);
  const out: PaymentRecord[] = [];
  let payer: string | null = null,
    payerIdEdi: string | null = null,
    inPayerLoop = false,
    checkDate: string | null = null,
    checkNo: string | null = null;
  let clp: X12Segment | null = null,
    clpIdx = 0,
    lineIdx = 0,
    cur: PaymentRecord | null = null,
    claimPr = 0;
  const flush = () => {
    if (cur) out.push(cur);
    cur = null;
  };
  segments.forEach((s, i) => {
    switch (s[0]) {
      case "BPR":
        checkDate = x12Date(s[16]);
        break;
      case "TRN":
        checkNo = s[2] ?? null;
        break;
      case "N1":
        inPayerLoop = s[1] === "PR";
        if (s[1] === "PR") {
          payer = s[2] ?? null;
          if (s[4]) payerIdEdi = normalizePayerId(s[4]);
        }
        break;
      case "CLP":
        flush();
        inPayerLoop = false;
        clp = s;
        clpIdx++;
        lineIdx = 0;
        claimPr = num(s[5]) ?? 0;
        break;
      case "SVC": {
        flush();
        if (!clp) break;
        lineIdx++;
        const proc = (s[1] ?? "").split(component);
        const clpFiling = normalizeFinancialClass(clp[6]).financialClass;
        cur = {
          row: i + 1,
          clp_index: clpIdx,
          claim_number: clp[1],
          line_no: lineIdx,
          cpt: (proc[1] ?? "").toUpperCase() || null,
          payer,
          payer_id_edi: payerIdEdi,
          financial_class: clpFiling,
          remitted_modifiers: proc
            .slice(2, 6)
            .filter(Boolean)
            .map((m) => m.toUpperCase()),
          cas_adjustments: [],
          billed: num(s[2]),
          allowed: null,
          paid: num(s[3]),
          patient_resp: 0,
          group: null,
          carcs: [],
          pr_carcs: [],
          rarc: [],
          status: clp[2] ?? null,
          check_date: checkDate,
          check_number: checkNo,
        };
        break;
      }
      case "CAS": {
        if (!cur) break;
        const group = s[1];
        for (let k = 2; k + 1 < s.length; k += 3) {
          const code = s[k],
            amt = num(s[k + 1]) ?? 0;
          if (!code) continue;
          cur.cas_adjustments?.push({ group: group ?? "", carc: code, amount: amt });
          if (group === "PR") {
            cur.pr_carcs.push(code);
            cur.patient_resp = round2((cur.patient_resp ?? 0) + amt);
          } else {
            cur.carcs.push(code);
            cur.group = cur.group ?? group;
          }
        }
        break;
      }
      case "REF":
        if (!clp && s[1] === "2U" && s[2] && (inPayerLoop || !payerIdEdi)) {
          payerIdEdi = normalizePayerId(s[2]);
          break;
        }
        if (cur && s[1] === "6R" && s[2]) {
          const ref = s[2].trim();
          if (/^\d+$/.test(ref)) cur.line_no = parseInt(ref, 10);
          else {
            const suffix = ref.slice(cur.claim_number.length);
            const m = ref.startsWith(cur.claim_number) ? /^[-_:](\d+)$/.exec(suffix) : null;
            if (m?.[1]) cur.line_no = parseInt(m[1], 10);
          }
        }
        break;
      case "AMT":
        if (cur && s[1] === "B6") cur.allowed = num(s[2]);
        break;
      case "LQ":
        if (cur && s[1] === "HE" && s[2]) cur.rarc.push(s[2]);
        break;
      case "SE":
        flush();
        clp = null;
        break;
    }
  });
  flush();
  // allowed not sent: paid + patient responsibility (PR) is the allowed amount
  for (const r of out)
    if (r.allowed === null && r.paid !== null)
      r.allowed = round2(r.paid + (r.patient_resp ?? 0));
  void claimPr;
  return out;
}

export type ClaimRecord = {
  row: number;
  claim_number: string;
  dos: string;
  acct: string;
  patient_name: string;
  patient_key: string;
  rendering_npi: string;
  provider_name: string;
  payer: string;
  payer_id_edi?: string | null;
  financial_class?: string | null;
  pos: string;
  created: string | null;
  frequency_code?: string;
  original_ref?: string | null;
  submitted_at?: string | null;
  lines: {
    line_no: number;
    cpt: string;
    modifiers: string[];
    units: number;
    icd10: string[];
    charge: number;
    dos?: string;
  }[];
};

const x12Time = (v?: string): string => {
  const digits = (v ?? "").replace(/\D/g, "");
  if (!digits) return "000000";
  return digits.slice(0, 6).padEnd(6, "0");
};
const x12ShortDate = (v?: string): string | null => {
  const s = (v ?? "").trim();
  if (!/^\d{6}$/.test(s)) return null;
  const yy = parseInt(s.slice(0, 2), 10);
  const yyyy = yy >= 70 ? 1900 + yy : 2000 + yy;
  return `${yyyy}-${s.slice(2, 4)}-${s.slice(4, 6)}`;
};

/** Rank X12 837P CLM05-3 claim frequency codes on equal timestamps: 8 (void) > 7 (replacement) > 1 (original). */
export function claimFrequencyRank(code?: string | null): number {
  const c = (code ?? "1").trim().toUpperCase();
  if (c === "8") return 3;
  if (c === "7") return 2;
  return 1;
}

export type ClaimSubmissionMeta = {
  submitted_at?: string | null;
  created?: string | null;
  frequency_code?: string | null;
  row?: number | null;
  source_order?: string | null;
};

/** Positive if incoming is newer/supersedes existing; negative if existing is newer; 0 if tied. */
export function compareClaimSubmissions(
  incoming: ClaimSubmissionMeta,
  existing: ClaimSubmissionMeta,
): number {
  const inStamp = (incoming.submitted_at ?? (incoming.created ? `${incoming.created}T000000` : "")) || "";
  const exStamp = (existing.submitted_at ?? (existing.created ? `${existing.created}T000000` : "")) || "";
  if (inStamp && exStamp && inStamp !== exStamp) {
    const inDate = inStamp.slice(0, 10);
    const exDate = exStamp.slice(0, 10);
    if (inDate !== exDate) return inDate > exDate ? 1 : -1;
    const inHasTime = inStamp.length > 10 && !inStamp.endsWith("T000000");
    const exHasTime = exStamp.length > 10 && !exStamp.endsWith("T000000");
    if (inHasTime && exHasTime) return inStamp > exStamp ? 1 : -1;
  }
  const freqDiff = claimFrequencyRank(incoming.frequency_code) - claimFrequencyRank(existing.frequency_code);
  if (freqDiff !== 0) return freqDiff;
  if (inStamp !== exStamp) return inStamp > exStamp ? 1 : -1;
  if (
    incoming.source_order &&
    existing.source_order &&
    incoming.source_order !== existing.source_order
  )
    return incoming.source_order > existing.source_order ? 1 : -1;
  if (
    typeof incoming.row === "number" &&
    typeof existing.row === "number" &&
    incoming.row !== existing.row
  )
    return incoming.row > existing.row ? 1 : -1;
  return 0;
}

export type ResolvedClaimGroup = {
  claim_number: string;
  winner: ClaimRecord;
  history: { claim: ClaimRecord; status: "superseded" | "voided" }[];
  voided: boolean;
};

/** Collapse repeated claim numbers inside one file: latest submission wins, earlier versions become history. */
export function resolveClaimVersions(claims: ClaimRecord[]): ResolvedClaimGroup[] {
  const grouped = new Map<string, ClaimRecord[]>();
  for (const c of claims) {
    const key = c.claim_number.trim();
    const list = grouped.get(key);
    if (list) list.push(c);
    else grouped.set(key, [c]);
  }
  const resolved: ResolvedClaimGroup[] = [];
  for (const [claim_number, list] of grouped) {
    const ordered = [...list].sort((a, b) => {
      const cmp = compareClaimSubmissions(a, b);
      return cmp !== 0 ? cmp : a.row - b.row;
    });
    const winner = ordered[ordered.length - 1]!;
    const voided = (winner.frequency_code ?? "1").trim() === "8";
    const history = ordered.slice(0, -1).map((claim) => ({
      claim,
      status: (voided ? "voided" : "superseded") as "superseded" | "voided",
    }));
    resolved.push({ claim_number, winner, history, voided });
  }
  return resolved;
}

/** 837P: one ClaimRecord per CLM (lines from SV1, diagnoses from HI pointers). */
export function parse837P(text: string): ClaimRecord[] {
  const { segments, component } = tokenizeX12(text);
  const out: ClaimRecord[] = [];
  let created: string | null = null,
    submittedAt: string | null = null,
    isaSubmittedAt: string | null = null,
    payer = "",
    payerIdEdi: string | null = null,
    financialClass: string | null = null,
    billingNpi = "",
    subscriber = { name: "", id: "", dob: "" };
  let patient: { name: string; dob: string } | null = null;
  let claim: ClaimRecord | null = null,
    dx: string[] = [],
    lastNm1 = "",
    line: ClaimRecord["lines"][number] | null = null;
  let lineNpi = "";
  const finishLine = () => {
    if (claim && line) {
      claim.lines.push(line);
      if (lineNpi && !claim.rendering_npi) claim.rendering_npi = lineNpi;
    }
    line = null;
    lineNpi = "";
  };
  const finishClaim = () => {
    finishLine();
    if (claim) {
      if (!claim.rendering_npi) claim.rendering_npi = billingNpi;
      if (!claim.dos)
        claim.dos =
          claim.lines
            .map((l) => l.dos)
            .filter(Boolean)
            .sort()[0] ?? "";
      out.push(claim);
    }
    claim = null;
    dx = [];
  };
  segments.forEach((s, i) => {
    switch (s[0]) {
      case "ISA": {
        const d = x12ShortDate(s[9]);
        isaSubmittedAt = d ? `${d}T${x12Time(s[10])}` : null;
        break;
      }
      case "BHT": {
        created = x12Date(s[4]);
        submittedAt = created ? `${created}T${x12Time(s[5])}` : isaSubmittedAt;
        break;
      }
      case "HL":
        finishClaim();
        if (s[3] === "22") {
          patient = null;
          payer = "";
          payerIdEdi = null;
          financialClass = null;
        }
        break;
      case "SBR":
        if (s[9]) financialClass = normalizeFinancialClass(s[9]).financialClass;
        break;
      case "NM1": {
        lastNm1 = s[1];
        const name = [s[4], s[3]].filter(Boolean).join(" ").trim();
        if (s[1] === "85" && s[8] === "XX") billingNpi = s[9] ?? "";
        if (s[1] === "IL") subscriber = { name, id: s[9] ?? "", dob: "" };
        if (s[1] === "QC") patient = { name, dob: "" };
        if (s[1] === "PR") {
          payer = s[3] ?? "";
          if (s[9]) payerIdEdi = normalizePayerId(s[9]);
        }
        if (s[1] === "82") {
          if (line) {
            lineNpi = s[9] ?? "";
          } else if (claim) {
            claim.rendering_npi = s[9] ?? "";
            claim.provider_name = name;
          }
        }
        break;
      }
      case "DMG":
        if (lastNm1 === "IL") subscriber.dob = s[2] ?? "";
        if (lastNm1 === "QC" && patient) patient.dob = s[2] ?? "";
        break;
      case "CLM": {
        finishClaim();
        const clm05 = (s[5] ?? "").split(component);
        const pos = clm05[0] ?? "";
        const frequencyCode = (clm05[2] ?? "1").trim() || "1";
        const who = patient ?? { name: subscriber.name, dob: subscriber.dob };
        const claimNo = (s[1] ?? "").trim();
        claim = {
          row: i + 1,
          claim_number: claimNo,
          dos: "",
          acct: claimNo,
          patient_name: who.name,
          patient_key: `${subscriber.id}|${who.name.toLowerCase()}|${who.dob}`,
          rendering_npi: "",
          provider_name: "",
          payer,
          payer_id_edi: payerIdEdi,
          financial_class: financialClass,
          pos,
          created,
          frequency_code: frequencyCode,
          original_ref: null,
          submitted_at: submittedAt ?? isaSubmittedAt,
          lines: [],
        };
        break;
      }
      case "REF":
        if (claim && !line && s[1] === "EA" && s[2]) claim.acct = s[2];
        if (claim && !line && s[1] === "F8" && s[2]) claim.original_ref = s[2].trim();
        break;
      case "HI": {
        for (const el of s.slice(1)) {
          const [q, code] = el.split(component);
          if (code && /^(ABK|ABF|BK|BF)$/.test(q)) dx.push(code.replace(/\./g, "").toUpperCase());
        }
        break;
      }
      case "LX":
        finishLine();
        break;
      case "SV1": {
        finishLine();
        if (!claim) break;
        const proc = (s[1] ?? "").split(component);
        const ptrs = (s[7] ?? "")
          .split(component)
          .map((p) => parseInt(p, 10))
          .filter((p) => p > 0);
        line = {
          line_no: claim.lines.length + 1,
          cpt: (proc[1] ?? "").toUpperCase(),
          modifiers: proc
            .slice(2, 6)
            .filter(Boolean)
            .map((m) => m.toUpperCase()),
          units: parseFloat(s[4] ?? "1") || 1,
          icd10: ptrs.map((p) => dx[p - 1]).filter(Boolean),
          charge: num(s[2]) ?? 0,
        };
        break;
      }
      case "DTP": {
        if (s[1] !== "472") break;
        const d = s[2] === "RD8" ? x12Date((s[3] ?? "").split("-")[0]) : x12Date(s[3]);
        if (line && d) line.dos = d;
        else if (claim && d) claim.dos = d;
        break;
      }
      case "SE":
        finishClaim();
        break;
    }
  });
  finishClaim();
  return out.map((c) => ({ ...c, dos: c.dos || c.lines[0]?.dos || "" }));
}

// ---------------------------------------------------------------------
// 3. Spreadsheet templates: canonical field -> accepted header names
// ---------------------------------------------------------------------
export const TEMPLATES: Record<
  string,
  { label: string; required: string[]; fields: Record<string, string[]> }
> = {
  charge_detail: {
    label: "Charge detail",
    required: [
      "claim_number",
      "line_no",
      "patient_account",
      "dos",
      "rendering_npi",
      "payer",
      "cpt",
      "charge",
    ],
    fields: {
      claim_number: ["claim #", "claim number", "claim no", "claim id", "claimid", "encounter id"],
      line_no: ["line #", "line number", "line no", "line", "seq", "service line", "detail id"],
      patient_account: [
        "patient acct",
        "patient account",
        "account #",
        "account number",
        "acct #",
        "mrn",
      ],
      dos: ["dos", "date of service", "service date", "from date"],
      dos_start: [
        "start date of service",
        "start/end date of service",
        "service start date",
        "start dos",
      ],
      dos_end: ["end date of service", "service end date", "end dos"],
      rendering_npi: ["rendering npi", "provider npi", "npi"],
      provider_name: ["rendering provider", "provider", "provider name"],
      payer: ["primary payer", "payer", "insurance", "payer name", "primary insurance"],
      payer_id: ["payer id", "payer_id", "edi payer id", "electronic payer id", "insurance id", "plan id", "carrier id", "payor id"],
      financial_class: ["financial class", "fin class", "payer type", "insurance type", "plan type", "payer class", "coverage type", "filing indicator"],
      pos: ["pos", "place of service", "facility pos"],
      cpt: ["cpt", "cpt code", "procedure", "procedure code", "hcpcs", "cpt/hcpcs"],
      modifiers: ["modifiers", "modifier", "mods"],
      units: ["units", "unit", "qty", "cpt units", "service units", "billed units", "billed unit"],
      icd10: ["dx codes", "diagnosis", "diagnosis codes", "icd10", "icd-10", "dx"],
      charge: ["charge amt", "charge", "charges", "billed", "charge amount"],
      claim_created: [
        "claim created",
        "claim date",
        "created date",
        "entry date",
        "posted date",
        "submission date",
        "submit date",
        "post date",
      ],
      billing_npi: ["billing npi", "practice npi", "group npi", "organization npi"],
      claim_voided: ["claim voided", "voided", "is voided", "void flag"],
    },
  },
  charge_payment: {
    label: "Financial analysis (charges + payments)",
    required: [
      "claim_number",
      "line_no",
      "dos",
      "rendering_npi",
      "payer",
      "cpt",
      "charge",
      "paid",
    ],
    fields: {
      claim_number: ["claim #", "claim number", "claim no", "claim id", "claimid", "encounter id"],
      line_no: ["line #", "line number", "line no", "line", "seq", "service line", "detail id"],
      patient_account: [
        "patient acct",
        "patient account",
        "account #",
        "account number",
        "acct #",
        "mrn",
      ],
      dos: ["dos", "date of service", "service date", "from date"],
      dos_start: [
        "start date of service",
        "start/end date of service",
        "service start date",
        "start dos",
      ],
      dos_end: ["end date of service", "service end date", "end dos"],
      rendering_npi: ["rendering npi", "provider npi", "npi"],
      provider_name: ["rendering provider", "provider", "provider name"],
      payer: ["primary payer", "payer", "insurance", "payer name", "primary insurance"],
      payer_id: ["payer id", "payer_id", "edi payer id", "electronic payer id", "insurance id", "plan id", "carrier id", "payor id"],
      financial_class: ["financial class", "fin class", "payer type", "insurance type", "plan type", "payer class", "coverage type", "filing indicator"],
      pos: ["pos", "place of service", "facility pos"],
      cpt: ["cpt", "cpt code", "procedure", "procedure code", "hcpcs", "cpt/hcpcs"],
      modifiers: ["modifiers", "modifier", "mods"],
      units: ["units", "unit", "qty", "cpt units", "service units", "billed units", "billed unit"],
      icd10: ["dx codes", "diagnosis", "diagnosis codes", "icd10", "icd-10", "dx"],
      charge: ["charge amt", "charge", "charges", "billed", "charge amount"],
      paid: ["paid", "paid amt", "payment", "insurance paid", "payer payment"],
      patient_resp: ["patient resp", "patient responsibility", "pt resp", "patient payment"],
      contractual_adj: ["contractual adjustment", "contractual adj"],
      payer_withheld: ["payer withheld", "withheld", "payer withhold", "withhold"],
      writeoff_adj: [
        "writeoff adjustment",
        "write-off adjustment",
        "write off adjustment",
        "writeoff",
        "write-off",
      ],
      refund: ["refund", "refunds", "payer refund", "patient refund"],
      fee_schedule_allowed: ["fee schedule allowed fee", "fee schedule allowed", "fee schedule fee"],
      allowed: ["payment allowed", "allowed", "allowed amt", "allowed amount"],
      claim_status: ["claim status code", "claim status", "status code", "clp02"],
      claim_voided: ["claim voided", "voided", "is voided", "void flag"],
      claim_created: [
        "claim created",
        "claim date",
        "created date",
        "entry date",
        "posted date",
        "submission date",
        "submit date",
        "post date",
      ],
      billing_npi: ["billing npi", "practice npi", "group npi", "organization npi"],
      group_code: ["adj group", "group code", "adjustment group"],
      carc: ["carc", "reason code", "adj reason", "adjustment reason"],
      rarc: ["rarc", "remark code", "remark codes"],
      check_date: [
        "check date",
        "payment check date",
        "payment date",
        "paid date",
        "eft date",
        "remit date",
        "remittance date",
      ],
      check_number: ["check #", "check number", "eft #", "trace number"],
    },
  },
  payment_detail: {
    label: "Payment detail",
    required: ["claim_number", "line_no", "paid"],
    fields: {
      claim_number: ["claim #", "claim number", "claim no", "claim id"],
      line_no: ["line #", "line number", "line no", "line"],
      cpt: ["cpt", "cpt code", "procedure code"],
      payer: ["payer", "payer name", "insurance"],
      payer_id: ["payer id", "payer_id", "edi payer id", "electronic payer id", "insurance id", "plan id", "carrier id", "payor id"],
      financial_class: ["financial class", "fin class", "payer type", "insurance type", "plan type", "payer class", "coverage type", "filing indicator"],
      billed: ["billed", "charge", "charge amt", "billed charge", "billed charges", "claim charges"],
      allowed: ["payment allowed", "allowed", "allowed amt", "allowed amount"],
      paid: ["paid", "paid amt", "payment", "insurance paid"],
      patient_resp: ["patient resp", "patient responsibility", "pt resp", "patient payment"],
      contractual_adj: ["contractual adjustment", "contractual adj"],
      adjustment_amount: [
        "adjustment amount",
        "adjustment_amount",
        "adj amount",
        "adj amt",
        "writeoff",
        "write-off",
        "write off",
        "adjustment",
      ],
      group_code: ["adj group", "group code", "adjustment group"],
      carc: ["carc", "reason code", "adj reason", "adjustment reason"],
      pr_carc: ["patient resp carc", "pr carc"],
      rarc: ["rarc", "remark code", "remark codes"],
      claim_status: ["claim status code", "claim status", "status code", "clp02"],
      check_date: [
        "check date",
        "payment check date",
        "payment date",
        "paid date",
        "eft date",
        "remit date",
        "remittance date",
      ],
      check_number: ["check #", "check number", "eft #", "trace number"],
    },
  },
  denial_report: {
    label: "Denial report",
    required: ["claim_number", "line_no", "denial_code"],
    fields: {
      claim_number: ["claim #", "claim number", "claim no", "claim id"],
      line_no: ["line #", "line number", "line no", "line"],
      cpt: ["cpt", "cpt code", "procedure code"],
      payer: ["payer", "payer name", "insurance"],
      payer_id: ["payer id", "payer_id", "edi payer id", "electronic payer id", "insurance id", "plan id", "carrier id", "payor id"],
      financial_class: ["financial class", "fin class", "payer type", "insurance type", "plan type", "payer class", "coverage type", "filing indicator"],
      group_code: ["group code", "adj group", "group"],
      denial_code: ["denial code", "carc", "reason code", "denial reason code"],
      rarc: ["rarc", "remark code", "remark codes"],
      amount: ["denied amount", "amount", "denial amount", "billed"],
      denial_date: [
        "denial date",
        "date denied",
        "remit date",
        "remittance date",
        "payment check date",
        "check date",
      ],
      appeal_deadline: ["appeal deadline", "appeal by", "appeal due"],
    },
  },
  ar_aging: {
    label: "A/R aging",
    required: ["payer", "b0_30", "b31_60", "b61_90", "b91_120", "b120"],
    fields: {
      payer: ["payer", "insurance", "payer name"],
      payer_id: ["payer id", "payer_id", "edi payer id", "electronic payer id", "insurance id", "plan id", "carrier id", "payor id"],
      claim_number: ["claim #", "claim number", "claim no", "claim id"],
      dos: ["dos", "date of service", "service date", "from date"],
      as_of: ["as of", "as of date", "as-of date", "report date", "aging date", "run date"],
      b0_30: [
        "0-30",
        "0 - 30",
        "current",
        "0-30 days",
        "0 - 30 days",
        "0 30 days",
        "0 to 30",
        "0 to 30 days",
        "current (0-30)",
        "0-30 (current)",
      ],
      b31_60: ["31-60", "31 - 60", "31-60 days", "31 - 60 days", "31 60 days", "31 to 60", "31 to 60 days"],
      b61_90: ["61-90", "61 - 90", "61-90 days", "61 - 90 days", "61 90 days", "61 to 90", "61 to 90 days"],
      b91_120: [
        "91-120",
        "91 - 120",
        "91-120 days",
        "91 - 120 days",
        "91 120 days",
        "91 to 120",
        "91 to 120 days",
      ],
      b120: [
        "120+",
        "121+",
        "over 120",
        "120+ days",
        "121+ days",
        ">120",
        "> 120",
        ">120 days",
        "> 120 days",
        "over 120 days",
        "120+ (over 120)",
      ],
      balance: [
        "balance",
        "outstanding balance",
        "ar balance",
        "a/r balance",
        "amount due",
        "insurance balance",
        "ins balance",
        "total balance",
        "total ar",
        "total a/r",
        "total insurance balance",
        "payer balance",
      ],
      days_outstanding: [
        "days outstanding",
        "age days",
        "age (days)",
        "days in ar",
        "days in a/r",
        "claim age",
        "aging days",
        "days old",
      ],
      aging_bucket: [
        "aging bucket",
        "age bucket",
        "aging category",
        "aging period",
        "ar bucket",
        "a/r bucket",
      ],
      claim_count: ["claim count"],
      financial_class: ["financial class", "fin class", "payer type", "insurance type", "plan type", "payer class", "coverage type"],
    },
  },
  fee_schedule: {
    label: "Payer fee schedule",
    required: ["payer", "cpt", "rate"],
    fields: {
      payer: ["payer", "insurance", "payer name"],
      payer_id: ["payer id", "payer_id", "edi payer id", "electronic payer id", "insurance id", "plan id", "carrier id", "payor id"],
      financial_class: ["financial class", "fin class", "payer type", "insurance type", "plan type", "payer class", "coverage type"],
      cpt: ["cpt", "cpt code", "code"],
      description: ["description"],
      modifier: ["modifier", "mod"],
      rate: [
        "rate",
        "allowed",
        "allowed amount",
        "contract rate",
        "fee",
        "amount",
        "fee amount",
        "contracted amount",
        "contracted allowed",
      ],
      effective_date: ["effective date", "effective from", "start date"],
      effective_to: ["effective to"],
    },
  },
  staff_roster: {
    label: "Staff roster",
    required: ["first_name", "last_name"],
    fields: {
      first_name: ["first name", "first", "given name"],
      last_name: ["last name", "last", "surname", "family name"],
      role: ["role", "title", "position", "job title"],
      npi: ["npi", "individual npi"],
      dob: ["dob", "date of birth", "birth date"],
      full_name: ["name", "full name", "staff name", "provider name"],
    },
  },
  cpt_frequency: {
    label: "CPT frequency by provider",
    required: ["cpt", "count"],
    fields: {
      provider_name: ["provider", "provider name", "rendering provider"],
      provider_npi: ["npi", "provider npi", "rendering npi"],
      cpt: ["cpt", "cpt code", "procedure code", "code"],
      count: ["count", "frequency", "units", "lines", "volume", "#"],
      period_start: ["from", "period start", "start date"],
      period_end: ["to", "period end", "end date"],
    },
  },
};

const norm = (s: string) =>
  s
    .trim()
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[_\s]+/g, " ");
// Alias additions apply to every template, so mapping and auto-detection agree.
const HEADER_ALIASES: Record<string, string[]> = {
  claim_number: ["claim identifier", "encounter number", "visit id", "claimid"],
  patient_account: [
    "patient account number",
    "patient acct #",
    "patient acct no",
    "patient id",
    "chart number",
    "account no",
  ],
  dos: ["service from date", "service date from", "servicedate"],
  rendering_npi: ["rendering provider npi", "performing provider npi"],
  provider_name: ["performing provider", "servicing provider", "rendering provider name"],
  cpt: ["procedurecode", "procedure code", "hcpcs code", "cpt hcpcs code", "cpt hcpcs"],
  modifiers: ["mod", "modifier 1", "modifier1"],
  charge: ["billed amount", "billed charges", "billed charge", "charge total", "gross charge"],
  payer: [
    "insurance name",
    "insurance carrier",
    "carrier",
    "primary payer",
    "primary insurance",
    "insurance payer",
    "primary insurance name",
    "primary payer name",
  ],
  paid: ["payment amount", "insurance payment", "paid amount", "payer payment"],
  denial_code: ["adjustment reason code", "carc code", "denial reason carc", "cas code"],
  carc: ["adjustment reason code", "carc code", "denial reason carc", "cas code"],
  group_code: ["denial group"],
  rarc: ["remark codes rarc"],
  icd10: ["diagnosis code 1", "icd10 1"],
  check_number: ["check/eft #", "payment check no", "check no"],
  posting_date: ["posting date", "posted date", "adjustment posting date"],
  posted_by_name: ["posted by", "posting user", "adjustment posted by"],
  posting_reason: ["posting reason", "adjustment reason", "writeoff reason"],
};
TEMPLATES.rejection_report = {
  label: "Rejection report", required: ["claim_number", "rejection_code", "rejection_status"],
  fields: {
    claim_number: ["claim id", "claim number", "claim #"], patient_account: ["patient acct #", "patient account", "patient acct no"],
    payer: ["payer", "payer name"], payer_id: ["payer id"], dos: ["dos", "date of service"],
    submitted_at: ["submission date", "submitted date"], rejected_at: ["rejection date", "rejected date"],
    rejection_source: ["source"], rejection_code: ["rejection code"], rejection_reason: ["rejection reason"],
    billed: ["billed", "billed amount"], rejection_status: ["status"], resubmitted_at: ["resubmission date", "fixed date"],
    resolution_days: ["days to resolve / days open", "days to resolve", "days open"],
  },
};
TEMPLATES.patient_ar = {
  label: "Patient A/R aging", required: ["as_of", "patient_account", "b0_30", "b31_60", "b61_90", "b91_120", "b120"],
  fields: { ...TEMPLATES.ar_aging.fields, patient_account: ["patient account", "patient acct #", "patient acct no", "account number"] },
};
for (const template of Object.values(TEMPLATES)) {
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (template.fields[field]) template.fields[field].push(...aliases);
  }
}
for (let n = 1; n <= 4; n++) {
  const icdAliases = [
    `icd${n} code`,
    `icd ${n} code`,
    `icd-${n} code`,
    `icd${n}`,
    `icd ${n}`,
    `icd-${n}`,
    `icd10 ${n}`,
    `icd-10 ${n}`,
    `diagnosis code ${n}`,
    `dx ${n}`,
    `dx${n}`,
  ];
  const modAliases = [`modifier ${n}`, `modifier${n}`, `mod ${n}`, `mod${n}`];
  TEMPLATES.charge_detail.fields[`icd10_${n}`] = icdAliases;
  TEMPLATES.charge_detail.fields[`modifier_${n}`] = modAliases;
  TEMPLATES.charge_payment.fields[`icd10_${n}`] = [...icdAliases];
  TEMPLATES.charge_payment.fields[`modifier_${n}`] = [...modAliases];
}
// Template headers are aliases of the parser fields they fill, so downloads never drift.
for (const t of UPLOAD_TEMPLATES) {
  for (const col of t.columns) {
    const fields = TEMPLATES[t.type]?.fields;
    if (col.field && fields?.[col.field]) fields[col.field].push(col.header.replace(/_/g, " "));
  }
}
export const headerSignature = (headers: string[]) => headers.map(norm).join("|");

/** Summary/calculated eCW columns like "Total(Billed Charge)" are never mapped. */
export function isTotalHeader(h: string): boolean {
  return /^total\s*\(/i.test(h.trim());
}

const TOTAL_LABEL_RE =
  /^(?:(?:grand|report|overall|group|payer|provider|facility|practice|location|claim)\s+|sub[\s-]?)?totals?(?:\s*[:(\-].*)?$|^(?:summary|sub[\s-]?total)\b|\b(?:grand|report|overall|sub[\s-]?)\s*totals?\b|(?:^|\s|[-:])totals?$/i;
/** Unambiguous total/subtotal row markers (never matches payers like "Total Health Plan"). */
export function isTotalLabel(v: string): boolean {
  const s = v.trim();
  return Boolean(s && TOTAL_LABEL_RE.test(s));
}

const IGNORED_PATIENT_HEADERS = new Set([
  "patient",
  "patient name",
  "patient full name",
  "patient first name",
  "patient last name",
  "patient middle name",
  "patient dob",
  "dob",
  "date of birth",
  "birth date",
  "patient birth date",
  "age",
  "patient age",
  "gender",
  "patient gender",
  "sex",
  "patient sex",
  "race",
  "patient race",
  "ethnicity",
  "patient ethnicity",
  "address",
  "patient address",
  "address 1",
  "address 2",
  "address line 1",
  "address line 2",
  "patient address 1",
  "patient address 2",
  "street",
  "street address",
  "patient street",
  "city",
  "patient city",
  "state",
  "patient state",
  "zip",
  "zip code",
  "patient zip",
  "patient zip code",
  "postal code",
  "phone",
  "phone no",
  "phone number",
  "patient phone",
  "patient phone no",
  "patient phone number",
  "home phone",
  "home phone no",
  "home phone number",
  "work phone",
  "work phone no",
  "work phone number",
  "mobile phone",
  "mobile phone no",
  "mobile phone number",
  "cell phone",
  "cell phone no",
  "cell phone number",
  "telephone",
  "telephone number",
  "subscriber no",
  "subscriber number",
  "subscriber id",
  "primary subscriber no",
  "primary subscriber id",
  "secondary subscriber no",
  "secondary subscriber id",
  "patient subscriber no",
  "member id",
  "policy no",
  "policy number",
]);
/** Patient demographic headers ignored and never stored (Patient Acct No stays allowed for hashing). */
export function isIgnoredPatientHeader(h: string): boolean {
  const n = norm(h);
  if (IGNORED_PATIENT_HEADERS.has(n)) return true;
  if (
    /^patient\s+(?:dob|birth|age|gender|sex|race|ethnicity|address|street|city|state|zip|postal|phone|home|work|mobile|cell|subscriber)/.test(
      n,
    )
  )
    return true;
  if (/^(?:home|work|mobile|cell|day|evening|primary|secondary)\s+(?:phone|tel|telephone)\b/.test(n))
    return true;
  if (/^(?:primary|secondary|tertiary)?\s*subscriber\s+(?:no|number|id)\b/.test(n)) return true;
  return false;
}

const normalizedPm = (value: string | null) => {
  const pm = value?.trim().toLowerCase() ?? "";
  return ["", "unknown", "other"].includes(pm) ? null : pm;
};
type SavedMapping = {
  mapping: Record<string, string>;
  report_type: string;
  org_id: string | null;
  pm_system: string | null;
};
export async function loadSavedMapping(
  db: SupabaseClient,
  orgId: string,
  signature: string,
  reportType: string,
): Promise<SavedMapping | undefined> {
  const org = must(
    await db.from("organizations").select("pm_system").eq("id", orgId).single(),
    "load mapping PM",
  ) as { pm_system: string | null };
  const pm = normalizedPm(org.pm_system);
  let global: SavedMapping | undefined;
  // Page before normalizing: newer wrong-PM templates must not hide a matching mapping.
  for (let offset = 0; ; offset += 1000) {
    const saved = must(
      await db
        .from("column_mappings")
        .select("mapping,report_type,org_id,pm_system")
        .eq("header_signature", signature)
        .eq("report_type", reportType)
        .or(`org_id.eq.${orgId},org_id.is.null`)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 999),
      "load mappings",
    ) as SavedMapping[];
    for (const mapping of saved) {
      if (pm !== null && normalizedPm(mapping.pm_system) !== pm) continue;
      if (mapping.org_id === orgId) return mapping;
      global ??= mapping;
    }
    if (saved.length < 1000) return global;
  }
}

/** Find the header row (first row with >= 3 recognized names, or matching a saved mapping) and map columns. */
export function mapColumns(
  rows: string[][],
  reportType: string,
  saved?: Record<string, string> | null,
) {
  const t = TEMPLATES[reportType];
  if (!t) throw new Error(`Unsupported report type: ${reportType}`);
  const known = new Set(Object.values(t.fields).flat().map(norm));
  let headerIndex = rows.findIndex(
    (r) =>
      r.filter(
        (c) =>
          !isTotalHeader(c) &&
          (reportType === "staff_roster" || !isIgnoredPatientHeader(c)) &&
          known.has(norm(c)),
      ).length >= Math.min(3, t.required.length),
  );
  if (saved) {
    const savedIdx = rows.findIndex((r) => r.filter((c) => saved[c] !== undefined).length >= 2);
    if (savedIdx >= 0) headerIndex = savedIdx;
  }
  if (headerIndex < 0)
    return { headerIndex: -1, map: {} as Mapping, missing: t.required, headers: [] as string[] };
  const headers = rows[headerIndex];
  const map: Mapping = {};
  headers.forEach((h, i) => {
    if (isTotalHeader(h)) return;
    if (reportType !== "staff_roster" && isIgnoredPatientHeader(h)) return;
    if (saved && saved[h] && saved[h] !== "ignore") {
      map[saved[h]] = i;
      return;
    }
    const hn = norm(h);
    for (const [field, names] of Object.entries(t.fields)) {
      if (map[field] === undefined && names.map(norm).includes(hn)) {
        map[field] = i;
        break;
      }
    }
  });
  let required = t.required;
  if (reportType === "charge_detail" || reportType === "charge_payment") {
    required = required.filter(
      (f) =>
        !(f === "rendering_npi" && map.provider_name !== undefined) &&
        !(f === "dos" && (map.dos_start !== undefined || map.dos_end !== undefined)) &&
        !(
          f === "patient_account" &&
          map.patient_account === undefined &&
          map.claim_number !== undefined &&
          map.cpt !== undefined
        ),
    );
  }
  if (
    reportType === "ar_aging" &&
    map.balance !== undefined &&
    (map.days_outstanding !== undefined || map.aging_bucket !== undefined)
  )
    required = ["payer", "balance"];
  if (reportType === "staff_roster" && map.full_name !== undefined) required = ["full_name"];
  return { headerIndex, map, missing: required.filter((f) => map[f] === undefined), headers };
}

/** Required-column evidence outranks incidental columns; close matches need confirmation. */
const EXPLICIT_DENIAL_HEADERS = new Set([
  "denial amount",
  "denied amount",
  "denial code",
  "denial reason code",
  "denial reason carc",
  "denial date",
  "date denied",
  "denial group",
  "appeal deadline",
  "appeal by",
  "appeal due",
]);

export function detectSpreadsheetType(rows: string[][]): string | null {
  const rejection = mapColumns(rows, "rejection_report");
  if (!rejection.missing.length) return "rejection_report";
  const patientAr = mapColumns(rows, "patient_ar");
  if (!patientAr.missing.length && patientAr.map.payer === undefined) return "patient_ar";
  const candidates: {
    type: string;
    required: number;
    score: number;
    complete: boolean;
    transactional: boolean;
    map: Mapping;
    headers: string[];
  }[] = [];
  for (const type of Object.keys(TEMPLATES)) {
    const { missing, map, headers } = mapColumns(rows, type);
    const score = Object.keys(map).length;
    const minimum =
      type === "charge_detail" ||
      type === "charge_payment" ||
      (["payment_detail", "denial_report"].includes(type) && map.cpt !== undefined)
        ? missing.filter((f) => f !== "line_no")
        : missing;
    const required =
      type === "ar_aging" &&
      map.balance !== undefined &&
      (map.days_outstanding !== undefined || map.aging_bucket !== undefined)
        ? ["payer", "balance"]
        : type === "staff_roster" && map.full_name !== undefined
          ? ["full_name"]
          : type === "charge_detail" || type === "charge_payment"
            ? TEMPLATES[type].required.filter(
                (f) =>
                  !(f === "rendering_npi" && map.provider_name !== undefined) &&
                  !(f === "dos" && (map.dos_start !== undefined || map.dos_end !== undefined)) &&
                  !(
                    f === "patient_account" &&
                    map.patient_account === undefined &&
                    map.claim_number !== undefined &&
                    map.cpt !== undefined
                  ),
              )
            : TEMPLATES[type].required;
    // Combined charge+payment exports (e.g. eCW 371.05) carry clinical/charge + financial columns,
    // never explicit denial headers or pure check-level remittance layouts without 371.05 columns.
    const isCombinedChargePayment =
      type === "charge_payment" &&
      !headers.some((h) => EXPLICIT_DENIAL_HEADERS.has(norm(h))) &&
      (map.icd10 !== undefined ||
        map.icd10_1 !== undefined ||
        map.fee_schedule_allowed !== undefined ||
        map.payer_withheld !== undefined ||
        map.writeoff_adj !== undefined ||
        map.refund !== undefined ||
        map.claim_voided !== undefined ||
        map.dos_end !== undefined ||
        (map.check_date === undefined && map.check_number === undefined && map.carc === undefined));
    const transactional =
      (["payment_detail", "denial_report"].includes(type) || isCombinedChargePayment) &&
      map.claim_number !== undefined;
    candidates.push({
      type,
      required: required.filter((f) => map[f] !== undefined).length,
      score,
      complete: minimum.length === 0 && (type !== "charge_payment" || isCombinedChargePayment),
      transactional,
      map,
      headers,
    });
  }
  // Missing mandatory columns cannot outrank a valid export of another type.
  const valid = candidates.filter((c) => c.complete && c.required > 0);
  const transactional = valid.filter((c) => c.transactional);
  const combinedCand = transactional.find((c) => c.type === "charge_payment");
  if (combinedCand) return "charge_payment";
  const payCand = transactional.find((c) => c.type === "payment_detail");
  const denCand = transactional.find((c) => c.type === "denial_report");
  if (
    payCand &&
    denCand &&
    denCand.headers.some((h) => EXPLICIT_DENIAL_HEADERS.has(norm(h))) &&
    payCand.map.check_date === undefined &&
    payCand.map.check_number === undefined &&
    payCand.map.patient_resp === undefined &&
    payCand.map.allowed === undefined
  ) {
    return "denial_report";
  }
  const [best, next] = (transactional.length ? transactional : valid).sort(
    (a, b) => b.required - a.required || b.score - a.score,
  );
  if (!best) return null;
  // Units alone must not turn an incomplete transactional export into a CPT summary.
  if (
    best.type === "cpt_frequency" &&
    candidates.some(
      (c) =>
        ["charge_detail", "charge_payment", "payment_detail", "denial_report"].includes(c.type) &&
        c.score > best.score,
    )
  )
    return null;
  if (next && best.required === next.required && best.score - next.score <= 1) return null;
  return best.type;
}

export const CLAIM_LEVEL_SUMMARY_MESSAGE =
  "This is a claim-level report. Upload a service-line (CPT) report, or 837P and 835 files.";

/** Detects claim-level charge/payment/denial summaries that omit CPT and line number. */
export function isClaimLevelSummary(rows: string[][]): boolean {
  if (detectSpreadsheetType(rows)) return false;
  const charge = mapColumns(rows, "charge_detail").map;
  const payment = mapColumns(rows, "payment_detail").map;
  const denial = mapColumns(rows, "denial_report").map;
  if (
    charge.cpt !== undefined ||
    charge.line_no !== undefined ||
    payment.cpt !== undefined ||
    payment.line_no !== undefined ||
    denial.cpt !== undefined ||
    denial.line_no !== undefined
  ) {
    return false;
  }
  const chargeClaimLevel =
    charge.claim_number !== undefined &&
    charge.charge !== undefined &&
    (charge.dos !== undefined || charge.payer !== undefined || charge.patient_account !== undefined);
  const paymentClaimLevel =
    payment.claim_number !== undefined &&
    payment.paid !== undefined &&
    (payment.check_date !== undefined ||
      payment.payer !== undefined ||
      payment.contractual_adj !== undefined ||
      payment.billed !== undefined ||
      payment.allowed !== undefined);
  const denialClaimLevel =
    denial.claim_number !== undefined &&
    denial.denial_code !== undefined &&
    (denial.amount !== undefined || denial.group_code !== undefined || denial.payer !== undefined);
  return chargeClaimLevel || paymentClaimLevel || denialClaimLevel;
}

export function recognizedHeaders(headers: string[]) {
  const known = new Set(
    Object.values(TEMPLATES)
      .flatMap((t) => Object.values(t.fields).flat())
      .map(norm),
  );
  return headers.filter((h) => !isTotalHeader(h) && known.has(norm(h)));
}

// ---------------------------------------------------------------------
// 4. Value helpers (unit-tested)
// ---------------------------------------------------------------------
export function parseMoney(v: string | undefined): number | null {
  if (v === undefined) return null;
  let s = v.trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[$,\s]/g, "");
  if (s.startsWith("-")) {
    neg = !neg;
    s = s.slice(1);
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  const n = Math.round(parseFloat(s) * 100) / 100;
  return neg ? -n : n;
}

export function parseDate(v: string | undefined): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*(?:-|to)\s*\d{1,2}\/\d{1,2}\/\d{2,4})?$/i);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})(?:\s*(?:-|to)\s*\d{1,2}\/\d{1,2}\/\d{2,4})?$/i);
  if (m) return `20${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

export const splitCodes = (v: string | undefined) =>
  (v ?? "")
    .split(/[;,\s|]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
/** Splits eCW CAS strings like "CO-97", "CO 16", or "CO-45; CO-97" into group + plain CARCs. */
export function parseCasCodes(
  raw: string | undefined,
  explicitGroup?: string,
): { group: string | null; carcs: string[] } {
  const carcs: string[] = [];
  let firstGroup: string | null = null;
  let denialGroup: string | null = null;
  for (const segment of (raw ?? "").split(/[;,|]+/)) {
    const s = segment.trim();
    if (!s) continue;
    const paired = s.match(/^(CO|PR|OA|PI|CR)[-\s:]+([A-Z0-9]+)$/i);
    if (paired) {
      const grp = paired[1].toUpperCase();
      const code = paired[2].toUpperCase();
      firstGroup ??= grp;
      if (!NON_DENIAL_CARC.has(code)) denialGroup ??= grp;
      carcs.push(code);
      continue;
    }
    for (const token of s.split(/\s+/)) {
      const t = token.trim();
      if (!t) continue;
      const m = t.match(/^(CO|PR|OA|PI|CR)[-:]([A-Z0-9]+)$/i);
      if (m) {
        const grp = m[1].toUpperCase();
        const code = m[2].toUpperCase();
        firstGroup ??= grp;
        if (!NON_DENIAL_CARC.has(code)) denialGroup ??= grp;
        carcs.push(code);
      } else {
        carcs.push(t.toUpperCase());
      }
    }
  }
  const explicit = explicitGroup?.trim().toUpperCase() || null;
  return { group: explicit ?? denialGroup ?? firstGroup, carcs };
}
export const normIcd = (v: string | undefined) => splitCodes(v).map((c) => c.replace(/\./g, ""));

export function guessPayerType(name: string): string {
  return inferPayerTypeFromName(name);
}

/** Patient-responsibility and contractual CARCs never count as a denial (PRD 8.1). */
export const NON_DENIAL_CARC = new Set(["1", "2", "3", "45"]);
const CARC_CATEGORY: Record<string, string> = {
  "26": "eligibility",
  "27": "eligibility",
  "31": "eligibility",
  "109": "eligibility",
  "200": "eligibility",
  "15": "prior_auth",
  "62": "prior_auth",
  "197": "prior_auth",
  "198": "prior_auth",
  "4": "coding_bundling",
  "11": "coding_bundling",
  "97": "coding_bundling",
  "234": "coding_bundling",
  "236": "coding_bundling",
  "50": "medical_necessity",
  "55": "medical_necessity",
  "56": "medical_necessity",
  "167": "medical_necessity",
  "16": "missing_info",
  "125": "missing_info",
  "252": "missing_info",
  "18": "duplicate",
  "29": "timely_filing",
  "96": "non_covered",
  "204": "non_covered",
  "22": "cob",
  "23": "cob",
  B7: "credentialing",
  "170": "credentialing",
  "185": "credentialing",
};
export function isDenied(
  paid: number | null,
  carcs: string[],
  status: string | null | undefined,
): boolean {
  const code = (status ?? "").trim();
  if (code === "22") return false;
  if (code === "4") return true;
  return (paid ?? 0) === 0 && carcs.some((c) => !NON_DENIAL_CARC.has(c));
}
export const denialCategory = (carcs: string[]) =>
  carcs.map((c) => CARC_CATEGORY[c]).find(Boolean) ?? "other";

/** Normalized payer alias key for matching equivalent carrier names across 837P, 835, and fee schedules. */
export function canonicalPayerAlias(name: string): string {
  let s = (name || "")
    .toLowerCase()
    .replace(/\bbcbs\b/g, "blue cross blue shield")
    .replace(/\bbc\/bs\b/g, "blue cross blue shield")
    .replace(/\buhc\b/g, "united healthcare")
    .replace(/\bmedicare\s+part\s+b\b.*$/g, "medicare part b")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  s = s
    .replace(/\b(inc|incorporated|llc|ltd|corp|corporation|co|company|plan|health|healthcare|insurance|new york|ny|ngs|mac)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.replace(/\s+/g, "");
}
const addDays = (d: string, n: number) =>
  new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

// ---------------------------------------------------------------------
// 5. PHI protection: AES-256-GCM encryption + salted SHA-256 hash
// ---------------------------------------------------------------------
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
/** Postgres bytea hex literal: \x + iv(12) + ciphertext, encrypted with the current key (row stores phi_key_id). */
export async function encryptPhi(plain: string | undefined | null): Promise<string | null> {
  if (!plain) return null;
  return encryptWithCurrent(plain);
}
export async function hashPatient(orgId: string, key: string): Promise<string> {
  const salt = Deno.env.get("PHI_SALT");
  if (!salt) throw new Error("PHI_SALT secret is not set");
  const d = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${salt}|${orgId}|${key.trim()}`),
  );
  return toHex(new Uint8Array(d));
}

/** Supplemental identities only: changing legacy hashes would break claim/version matching. */
export async function hashSupplementalIdentity(orgId: string, key: string, kind: "patient" | "claim"): Promise<string> {
  const secret = Deno.env.get("PHI_SALT");
  if (!secret) throw new Error("SUPPLEMENTAL_KEY_MISSING");
  const encoder = new TextEncoder();
  const signingKey = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", signingKey, encoder.encode(JSON.stringify(["supplemental-audit", kind, orgId, key.trim()])));
  return toHex(new Uint8Array(digest));
}

// ---------------------------------------------------------------------
// 6. Database writers
// ---------------------------------------------------------------------
const CHUNK = 500;
async function inChunks<T>(items: T[], fn: (chunk: T[]) => Promise<void>) {
  for (let i = 0; i < items.length; i += CHUNK) await fn(items.slice(i, i + CHUNK));
}
function must<T>(
  res: { data: T; error: { message: string; code?: string | null } | null },
  what: string,
): T {
  if (res.error) {
    const err = new Error(`${what}: ${res.error.message}`) as Error & {
      stage?: string;
      pgCode?: string;
    };
    err.stage = what;
    if (res.error.code) err.pgCode = res.error.code;
    throw err;
  }
  return res.data;
}

/** PHI-safe diagnostic code from an unexpected parse error (fixed stage/SQLSTATE only). */
export function safeParseFailureCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { pgCode?: unknown; stage?: unknown; message?: unknown };
  const stage =
    typeof e.stage === "string" && e.stage.trim()
      ? e.stage
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "_")
          .slice(0, 32)
      : "";
  const pgCode =
    typeof e.pgCode === "string" && /^[A-Z0-9]{3,12}$/i.test(e.pgCode.trim())
      ? e.pgCode.trim().toUpperCase()
      : "";
  if (pgCode && stage) return `${stage}_${pgCode}`;
  if (pgCode) return `PG_${pgCode}`;
  if (stage) return stage;
  if (typeof e.message === "string" && /^[A-Z0-9_]{3,40}$/.test(e.message.trim())) {
    return e.message.trim();
  }
  return undefined;
}

type PayerMeta = { payerIdEdi?: string | null; financialClass?: string | null };
type PayerCacheRow = {
  id: string;
  name: string;
  payer_id_edi?: string | null;
  financial_class?: string | null;
  payer_type?: string | null;
  standard_name?: string | null;
  standard_confirmed?: boolean | null;
  confirmed?: boolean | null;
};

async function payerResolver(db: SupabaseClient, orgId: string) {
  let hasFinancialClassCol = true;
  const queryPayers = async (withFc: boolean) =>
    (await db
      .from("payers")
      .select(
        withFc
          ? "id,name,payer_id_edi,financial_class,payer_type,standard_name,standard_confirmed,confirmed"
          : "id,name,payer_id_edi,payer_type,standard_name,standard_confirmed,confirmed",
      )
      .eq("org_id", orgId)) as unknown as {
      data: PayerCacheRow[] | null;
      error: { code?: string; message: string } | null;
    };
  let loadRes = await queryPayers(true);
  if (loadRes.error?.code === "42703") {
    hasFinancialClassCol = false;
    loadRes = await queryPayers(false);
  }
  const existing = must(loadRes, "load payers") ?? [];
  const byId = new Map<string, PayerCacheRow>();
  const byEdiId = new Map<string, string>();
  const byLower = new Map<string, string>();
  const byNorm = new Map<string, string>();
  const byAlias = new Map<string, string | null>();
  const remember = (p: PayerCacheRow) => {
    byId.set(p.id, p);
    const edi = normalizePayerId(p.payer_id_edi);
    if (edi) byEdiId.set(edi, p.id);
    byLower.set(p.name.toLowerCase(), p.id);
    byLower.set(p.name.trim().toLowerCase(), p.id);
    byNorm.set(norm(p.name), p.id);
    const alias = canonicalPayerAlias(p.name);
    if (alias.length >= 4) {
      const prev = byAlias.get(alias);
      if (prev === undefined) byAlias.set(alias, p.id);
      else if (prev !== p.id) byAlias.set(alias, null);
    }
  };
  existing.forEach(remember);
  const enrichIfNeeded = async (id: string, name: string, meta?: PayerMeta) => {
    const cur = byId.get(id);
    if (!cur) return;
    const edi = normalizePayerId(meta?.payerIdEdi);
    const fcInfo = normalizeFinancialClass(meta?.financialClass);
    const fc = fcInfo.financialClass;
    const patch: Record<string, unknown> = {};
    if (edi && !cur.payer_id_edi) patch.payer_id_edi = edi;
    if (hasFinancialClassCol && fc && (!cur.financial_class || cur.financial_class === "Other")) {
      patch.financial_class = fc;
    }
    const curUnknownType = !cur.payer_type || cur.payer_type === "other";
    if (curUnknownType) {
      const inferredType =
        fcInfo.payerType && fcInfo.payerType !== "other"
          ? fcInfo.payerType
          : inferPayerTypeFromName(cur.name || name);
      if (inferredType && inferredType !== "other") {
        patch.payer_type = inferredType;
      }
    }
    if (!cur.standard_confirmed) {
      const match = matchStandardPayer({
        name: cur.name || name,
        payerIdEdi: edi ?? cur.payer_id_edi ?? null,
        financialClass: fc ?? cur.financial_class ?? null,
      });
      if (match.confirmed && match.standardName) {
        patch.standard_name = match.standardName;
        patch.standard_confirmed = true;
        patch.confirmed = true;
        if (curUnknownType && !patch.payer_type && match.payerType !== "other") {
          patch.payer_type = match.payerType;
        }
      }
      if (hasFinancialClassCol && match.financialClass && !cur.financial_class && !patch.financial_class) {
        patch.financial_class = match.financialClass;
      }
    }
    if (Object.keys(patch).length === 0) return;
    const payersTable = db.from("payers") as unknown as {
      update?: (
        v: Record<string, unknown>,
      ) => { eq: (c: string, val: string) => Promise<{ error: { code?: string } | null }> };
    };
    if (typeof payersTable.update !== "function") return;
    const upd = await payersTable.update(patch).eq("id", id);
    if (upd.error?.code === "42703" && "financial_class" in patch) {
      hasFinancialClassCol = false;
      delete patch.financial_class;
      if (Object.keys(patch).length > 0) await payersTable.update(patch).eq("id", id);
    }
    remember({ ...cur, ...patch } as PayerCacheRow);
  };
  return async (name: string, meta?: PayerMeta): Promise<string | null> => {
    const trimmed = (name || "").trim();
    const edi = normalizePayerId(meta?.payerIdEdi);
    if (!trimmed && !edi) return null;
    const displayName = trimmed || `Payer ${edi}`;
    const lower = displayName.toLowerCase();
    const key = norm(displayName);
    const alias = canonicalPayerAlias(displayName);
    const hit =
      (edi ? byEdiId.get(edi) : undefined) ??
      byLower.get(lower) ?? byNorm.get(key) ?? (alias.length >= 4 ? (byAlias.get(alias) ?? undefined) : undefined);
    if (hit) {
      await enrichIfNeeded(hit, displayName, meta);
      return hit;
    }
    const match = matchStandardPayer({
      name: displayName,
      payerIdEdi: edi,
      financialClass: meta?.financialClass ?? null,
    });
    const row: Record<string, unknown> = {
      org_id: orgId,
      name: displayName,
      payer_type: match.payerType || guessPayerType(displayName),
      payer_id_edi: edi,
      standard_name: match.standardName,
      standard_confirmed: match.confirmed,
      confirmed: match.confirmed,
    };
    if (hasFinancialClassCol && match.financialClass) row.financial_class = match.financialClass;
    let res = await db.from("payers").insert(row).select("id").single();
    if (res.error?.code === "42703" && "financial_class" in row) {
      hasFinancialClassCol = false;
      delete row.financial_class;
      res = await db.from("payers").insert(row).select("id").single();
    }
    if (res.error?.code === "23505") {
      const reload = await queryPayers(hasFinancialClassCol);
      const latest = must(reload, "reload payers") ?? [];
      latest.forEach(remember);
      const found =
        (edi ? byEdiId.get(edi) : undefined) ??
        byLower.get(lower) ?? byNorm.get(key) ?? (alias.length >= 4 ? (byAlias.get(alias) ?? undefined) : undefined);
      if (found) {
        await enrichIfNeeded(found, displayName, meta);
        return found;
      }
    }
    const ins = must(res, "insert payer") as { id: string };
    remember({
      id: ins.id,
      name: displayName,
      payer_id_edi: edi,
      financial_class: hasFinancialClassCol ? match.financialClass : null,
      payer_type: String(row.payer_type),
      standard_name: match.standardName,
      standard_confirmed: match.confirmed,
      confirmed: match.confirmed,
    });
    return ins.id;
  };
}

const PROVIDER_TITLES = new Set(["dr", "doctor", "mr", "mrs", "ms", "miss"]);
const PROVIDER_CREDS = new Set([
  "md", "do", "np", "pa", "pac", "fnp", "fnpc", "aprn", "arnp", "rn", "bsn", "msn",
  "dnp", "dpm", "dds", "dmd", "od", "aud", "phd", "psyd", "lcsw", "lpc", "lmft",
  "pt", "dpt", "ot", "slp", "crna", "cnm", "mbbs", "facp", "facs", "faad",
  "ccca", "faaa", "bchis", "his", "jr", "sr", "ii", "iii", "iv",
]);
const stripProviderDecorators = (seg: string): string[] =>
  seg
    .toLowerCase()
    .replace(/\./g, "")
    .split(/[^a-z0-9'-]+/)
    .map((t) => t.replace(/^['-]+|['-]+$/g, ""))
    .filter((t) => {
      if (!t) return false;
      const compact = t.replace(/-/g, "");
      return !PROVIDER_TITLES.has(compact) && !PROVIDER_CREDS.has(compact);
    });
/** Normalized provider name keys handling "Dr. First Last", "Last, First", and credentials. */
export function providerNameKeys(raw: string): string[] {
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];
  const segments = trimmed
    .split(",")
    .map((s) => stripProviderDecorators(s))
    .filter((tokens) => tokens.length > 0);
  if (!segments.length) return [];
  const ordered =
    segments.length >= 2 ? [...segments.slice(1).flat(), ...segments[0]!] : segments[0]!;
  if (!ordered.length) return [];
  const keys = new Set<string>([ordered.join(" ")]);
  if (ordered.length >= 3) keys.add(`${ordered[0]} ${ordered[ordered.length - 1]}`);
  return [...keys];
}

/**
 * 837 only, before claims are matched: add rendering providers the practice does not have yet.
 * The SQL (migration 0192) is insert-only and idempotent per practice + NPI. Never fails an upload:
 * if the function is not installed or refuses, claims list the provider as not found, as before.
 */
async function addProvidersFromClaims(
  db: SupabaseClient,
  orgId: string,
  segments: readonly (readonly string[])[],
) {
  try {
    const { data: org } = await db
      .from("organizations")
      .select("group_npi")
      .eq("id", orgId)
      .maybeSingle();
    const { rows, facilityNpi } = renderingProvidersFromSegments(
      segments,
      (org as { group_npi?: string | null } | null)?.group_npi,
    );
    if (!rows.length) return;
    const { error } = await db.rpc("add_providers_from_claims", {
      p_org: orgId,
      p_rows: rows,
      p_facility_npi: facilityNpi,
    });
    if (error)
      console.error(
        JSON.stringify({ fn: "parse-file", code: `PROVIDERS_FROM_CLAIMS_${error.code ?? "ERR"}` }),
      );
  } catch {
    /* convenience only */
  }
}

async function providerResolver(db: SupabaseClient, orgId: string) {
  const provs = must(
    await db.from("providers").select("id,npi,full_name").eq("org_id", orgId),
    "load providers",
  ) as { id: string; npi: string | null; full_name: string }[];
  const byNpi = new Map(provs.filter((p) => p.npi).map((p) => [p.npi!.trim(), p.id]));
  const byLower = new Map(provs.map((p) => [p.full_name.trim().toLowerCase(), p.id]));
  const byName = new Map(provs.map((p) => [norm(p.full_name), p.id]));
  const byCanonical = new Map<string, string | null>();
  for (const p of provs) {
    for (const key of providerNameKeys(p.full_name)) {
      const prev = byCanonical.get(key);
      if (prev === undefined) byCanonical.set(key, p.id);
      else if (prev !== p.id) byCanonical.set(key, null);
    }
  }
  const unmatched = new Map<string, { npi: string; name: string; rows: number }>();
  const find = (npi: string, name: string) => {
    let canonicalHit: string | undefined;
    if (name) {
      for (const key of providerNameKeys(name)) {
        const hit = byCanonical.get(key);
        if (hit) {
          canonicalHit = hit;
          break;
        }
      }
    }
    const id =
      byNpi.get(npi.trim()) ??
      (name
        ? (byLower.get(name.trim().toLowerCase()) ?? byName.get(norm(name)) ?? canonicalHit)
        : undefined) ??
      null;
    if (!id) {
      const k = npi || name || "blank";
      const u = unmatched.get(k) ?? { npi, name, rows: 0 };
      u.rows++;
      unmatched.set(k, u);
    }
    return id;
  };
  return { find, unmatched: () => [...unmatched.values()] };
}

/** Claims + lines from charge detail rows or 837P (one active claim per claim_number; latest version wins, earlier/voided versions saved as history). */
async function writeClaims(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  claims: ClaimRecord[],
  errors: RowError[],
  overlap: Map<string, string>,
  replacedByNewer: Map<string, number>,
) {
  const sources = await loadUploadSources(db, orgId);
  const incoming = sources.get(fileId);
  if (!incoming) throw new Error("SOURCE_NOT_FOUND");

  type ExistingClaim = {
    id: string;
    claim_number: string;
    dos: string;
    pos: string | null;
    provider_id: string | null;
    payer_id: string | null;
    total_charge: number | null;
    claim_created: string | null;
    source_file_id: string | null;
    patient_hash: string | null;
    claim_frequency?: string | null;
    original_ref_number?: string | null;
    submitted_at?: string | null;
    version_number?: number | null;
  };
  type ExistingVersion = {
    claim_number: string;
    version_number: number;
    status: string;
    claim_frequency: string | null;
    claim_created: string | null;
    submitted_at: string | null;
    source_file_id: string | null;
    source_row: number | null;
  };

  let hasVersionCols = true;
  const existingByNumber = new Map<string, ExistingClaim>();
  for (let from = 0; ; from += 1000) {
    const baseCols: string =
      "id,claim_number,dos,pos,provider_id,payer_id,total_charge,claim_created,source_file_id,patient_hash";
    const selectCols: string = hasVersionCols
      ? `${baseCols},claim_frequency,original_ref_number,submitted_at,version_number`
      : baseCols;
    let res = await db
      .from("claims")
      .select(selectCols)
      .eq("org_id", orgId)
      .order("id")
      .range(from, from + 999);
    if (res.error && hasVersionCols && res.error.code === "42703") {
      hasVersionCols = false;
      res = await db
        .from("claims")
        .select(baseCols)
        .eq("org_id", orgId)
        .order("id")
        .range(from, from + 999);
    }
    const rows = must(res, "load claim sources") as unknown as ExistingClaim[];
    for (const row of rows) {
      const key = (row.claim_number ?? "").trim();
      if (key) existingByNumber.set(key, row);
    }
    if (rows.length < 1000) break;
  }

  let hasVersionsTable = true;
  const maxVersionByNumber = new Map<string, number>();
  const latestVoidByNumber = new Map<string, ExistingVersion>();
  const seenVersionKeys = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const res = await db
      .from("claim_versions")
      .select(
        "claim_number,version_number,status,claim_frequency,claim_created,submitted_at,source_file_id,source_row",
      )
      .eq("org_id", orgId)
      .order("id")
      .range(from, from + 999);
    if (res.error) {
      if (res.error.code === "42P01" || res.error.code === "PGRST205") {
        hasVersionsTable = false;
        break;
      }
      must(res, "load claim versions");
    }
    const rows = (res.data ?? []) as ExistingVersion[];
    for (const row of rows) {
      const key = (row.claim_number ?? "").trim();
      if (!key) continue;
      maxVersionByNumber.set(key, Math.max(maxVersionByNumber.get(key) ?? 0, row.version_number ?? 1));
      if (row.source_file_id && row.source_row != null)
        seenVersionKeys.add(`${key}|${row.source_file_id}|${row.source_row}`);
      if (row.status === "voided") {
        const cur = latestVoidByNumber.get(key);
        if (
          !cur ||
          compareClaimSubmissions(
            {
              submitted_at: row.submitted_at,
              created: row.claim_created,
              frequency_code: row.claim_frequency,
            },
            {
              submitted_at: cur.submitted_at,
              created: cur.claim_created,
              frequency_code: cur.claim_frequency,
            },
          ) > 0
        )
          latestVoidByNumber.set(key, row);
      }
    }
    if (rows.length < 1000) break;
  }

  const nextVersionNo = (claimNumber: string, existing?: ExistingClaim) => {
    const cur = Math.max(
      maxVersionByNumber.get(claimNumber) ?? 0,
      existing?.version_number ?? 0,
    );
    const next = cur + 1;
    maxVersionByNumber.set(claimNumber, next);
    return next;
  };

  const validIncoming: ClaimRecord[] = [];
  for (const c of claims) {
    if (!c.claim_number.trim()) {
      errors.push({ row: c.row, reason: "Missing claim number" });
      continue;
    }
    if (!c.dos) {
      errors.push({ row: c.row, reason: "Missing or invalid date of service" });
      continue;
    }
    if (!c.lines.length && (c.frequency_code ?? "1").trim() !== "8") {
      errors.push({ row: c.row, reason: "Claim has no valid service lines" });
      continue;
    }
    validIncoming.push({ ...c, claim_number: c.claim_number.trim() });
  }

  const resolved = resolveClaimVersions(validIncoming);
  const providers = await providerResolver(db, orgId);
  const payerId = await payerResolver(db, orgId);
  const incomingSourceOrder = incoming.original_name ?? "";
  const lineSnapshot = (c: ClaimRecord) =>
    c.lines.map((l) => ({
      line_no: l.line_no,
      cpt: l.cpt,
      modifiers: l.modifiers,
      units: l.units,
      icd10: l.icd10,
      charge: l.charge,
      ...(l.dos ? { dos: l.dos } : {}),
    }));
  const sumCharge = (c: ClaimRecord) =>
    Math.round(c.lines.reduce((s, l) => s + l.charge, 0) * 100) / 100;

  const versionRows: Record<string, unknown>[] = [];
  const queueVersionRow = (row: Record<string, unknown>) => {
    if (!hasVersionsTable) return;
    const key = `${row["claim_number"]}|${row["source_file_id"] ?? ""}|${row["source_row"] ?? ""}`;
    if (row["source_file_id"] && row["source_row"] != null) {
      if (seenVersionKeys.has(key)) return;
      seenVersionKeys.add(key);
    }
    versionRows.push(row);
  };

  const toSnapshotClaimIds = new Set<string>();
  const existingSnapshotsToWrite: {
    existing: ExistingClaim;
    status: "superseded" | "voided";
    supersededBy: string;
  }[] = [];
  const claimsToDelete: string[] = [];
  const claimsToUpdate: { id: string; row: Record<string, unknown>; claim: ClaimRecord }[] = [];
  const claimsToInsert: { row: Record<string, unknown>; claim: ClaimRecord }[] = [];
  const supersededPrevFiles = new Map<string, number>();

  for (const group of resolved) {
    const { claim_number, winner, history, voided } = group;
    const existing = existingByNumber.get(claim_number);
    const existingVoid = latestVoidByNumber.get(claim_number);
    const prevSource = sources.get(existing?.source_file_id ?? "");
    const is837PTo837P =
      incoming.detected_type === "837P" && prevSource?.detected_type === "837P";
    const chosenTier = chooseUploadSource(incoming, prevSource);
    if (prevSource && prevSource.id !== fileId && !is837PTo837P)
      overlap.set(prevSource.original_name, chosenTier.original_name);

    for (const h of history) {
      const hProviderId = providers.find(h.claim.rendering_npi, h.claim.provider_name);
      queueVersionRow({
        org_id: orgId,
        claim_id: existing?.id ?? null,
        claim_number,
        version_number: nextVersionNo(claim_number, existing),
        status: h.status,
        claim_frequency: (h.claim.frequency_code ?? "1").trim() || "1",
        original_ref_number: h.claim.original_ref ?? null,
        dos: h.claim.dos,
        pos: h.claim.pos || null,
        provider_id: hProviderId,
        payer_id: await payerId(h.claim.payer, {
          payerIdEdi: h.claim.payer_id_edi ?? null,
          financialClass: h.claim.financial_class ?? null,
        }),
        patient_hash: await hashPatient(orgId, h.claim.patient_key || h.claim.acct),
        total_charge: sumCharge(h.claim),
        claim_created: h.claim.created,
        submitted_at: h.claim.submitted_at ?? null,
        source_file_id: fileId,
        source_row: h.claim.row,
        superseded_by_file_id: fileId,
        lines: lineSnapshot(h.claim),
      });
    }

    // X12 beats CSV on overlapping claim numbers.
    if (prevSource && !is837PTo837P && chosenTier.id !== fileId) continue;

    const incomingMeta: ClaimSubmissionMeta = {
      submitted_at: winner.submitted_at,
      created: winner.created,
      frequency_code: winner.frequency_code ?? "1",
      row: winner.row,
      source_order: incomingSourceOrder,
    };

    // Never let an older file resurrect a claim already voided by a newer file.
    if (existingVoid && existingVoid.source_file_id !== fileId) {
      const voidSource = sources.get(existingVoid.source_file_id ?? "");
      const vsVoid = compareClaimSubmissions(incomingMeta, {
        submitted_at: existingVoid.submitted_at,
        created: existingVoid.claim_created,
        frequency_code: existingVoid.claim_frequency ?? "8",
        source_order: voidSource?.original_name ?? "",
      });
      if (vsVoid <= 0) {
        if (incoming.detected_type === "837P" && voidSource?.detected_type === "837P") {
          replacedByNewer.set(
            voidSource.original_name,
            (replacedByNewer.get(voidSource.original_name) ?? 0) + 1,
          );
        }
        const wProv = providers.find(winner.rendering_npi, winner.provider_name);
        queueVersionRow({
          org_id: orgId,
          claim_id: null,
          claim_number,
          version_number: nextVersionNo(claim_number),
          status: "superseded",
          claim_frequency: (winner.frequency_code ?? "1").trim() || "1",
          original_ref_number: winner.original_ref ?? null,
          dos: winner.dos,
          pos: winner.pos || null,
          provider_id: wProv,
          payer_id: await payerId(winner.payer, {
            payerIdEdi: winner.payer_id_edi ?? null,
            financialClass: winner.financial_class ?? null,
          }),
          patient_hash: await hashPatient(orgId, winner.patient_key || winner.acct),
          total_charge: sumCharge(winner),
          claim_created: winner.created,
          submitted_at: winner.submitted_at ?? null,
          source_file_id: fileId,
          source_row: winner.row,
          superseded_by_file_id: existingVoid.source_file_id,
          lines: lineSnapshot(winner),
        });
        continue;
      }
    }

    const sameFileReprocess = Boolean(existing && existing.source_file_id === fileId);
    if (existing && !sameFileReprocess) {
      const vsExisting = compareClaimSubmissions(incomingMeta, {
        submitted_at: existing.submitted_at,
        created: existing.claim_created,
        frequency_code: existing.claim_frequency ?? "1",
        source_order: prevSource?.original_name ?? "",
      });
      if (vsExisting < 0) {
        // Existing claim is newer: archive older incoming version as history only.
        if (is837PTo837P && prevSource) {
          replacedByNewer.set(
            prevSource.original_name,
            (replacedByNewer.get(prevSource.original_name) ?? 0) + 1,
          );
        }
        const wProv = providers.find(winner.rendering_npi, winner.provider_name);
        queueVersionRow({
          org_id: orgId,
          claim_id: existing.id,
          claim_number,
          version_number: nextVersionNo(claim_number, existing),
          status: "superseded",
          claim_frequency: (winner.frequency_code ?? "1").trim() || "1",
          original_ref_number: winner.original_ref ?? null,
          dos: winner.dos,
          pos: winner.pos || null,
          provider_id: wProv,
          payer_id: await payerId(winner.payer, {
            payerIdEdi: winner.payer_id_edi ?? null,
            financialClass: winner.financial_class ?? null,
          }),
          patient_hash: await hashPatient(orgId, winner.patient_key || winner.acct),
          total_charge: sumCharge(winner),
          claim_created: winner.created,
          submitted_at: winner.submitted_at ?? null,
          source_file_id: fileId,
          source_row: winner.row,
          superseded_by_file_id: existing.source_file_id,
          lines: lineSnapshot(winner),
        });
        continue;
      }
      toSnapshotClaimIds.add(existing.id);
      existingSnapshotsToWrite.push({
        existing,
        status: voided ? "voided" : "superseded",
        supersededBy: fileId,
      });
      if (is837PTo837P && prevSource) {
        supersededPrevFiles.set(prevSource.id, (supersededPrevFiles.get(prevSource.id) ?? 0) + 1);
      }
    }

    const providerId = providers.find(winner.rendering_npi, winner.provider_name);
    if (!providerId && !voided)
      errors.push({
        row: winner.row,
        reason: winner.rendering_npi
          ? `Provider not found (NPI ${winner.rendering_npi}); add them in Settings > Providers`
          : `Provider not found (${winner.provider_name || "blank"}); add them in Settings > Providers`,
      });
    const resolvedPayerId = await payerId(winner.payer, {
      payerIdEdi: winner.payer_id_edi ?? null,
      financialClass: winner.financial_class ?? null,
    });
    const patientHash = await hashPatient(orgId, winner.patient_key || winner.acct);

    if (voided) {
      queueVersionRow({
        org_id: orgId,
        claim_id: null,
        claim_number,
        version_number: nextVersionNo(claim_number, existing),
        status: "voided",
        claim_frequency: "8",
        original_ref_number: winner.original_ref ?? null,
        dos: winner.dos,
        pos: winner.pos || null,
        provider_id: providerId,
        payer_id: resolvedPayerId,
        patient_hash: patientHash,
        total_charge: sumCharge(winner),
        claim_created: winner.created,
        submitted_at: winner.submitted_at ?? null,
        source_file_id: fileId,
        source_row: winner.row,
        superseded_by_file_id: fileId,
        lines: lineSnapshot(winner),
      });
      if (existing) claimsToDelete.push(existing.id);
      continue;
    }

    const nextVer = sameFileReprocess
      ? (existing?.version_number ?? 1)
      : nextVersionNo(claim_number, existing);
    const baseRow: Record<string, unknown> = {
      org_id: orgId,
      source_file_id: fileId,
      claim_number,
      dos: winner.dos,
      pos: winner.pos || null,
      patient_account_enc: await encryptPhi(winner.acct),
      patient_name_enc: await encryptPhi(winner.patient_name),
      phi_key_id: currentKeyId(),
      patient_hash: patientHash,
      provider_id: providerId,
      payer_id: resolvedPayerId,
      claim_created: winner.created,
      total_charge: sumCharge(winner),
      ...(hasVersionCols
        ? {
            claim_frequency: (winner.frequency_code ?? "1").trim() || "1",
            original_ref_number: winner.original_ref ?? null,
            submitted_at: winner.submitted_at ?? null,
            version_number: nextVer,
          }
        : {}),
    };

    if (existing) claimsToUpdate.push({ id: existing.id, row: baseRow, claim: winner });
    else claimsToInsert.push({ row: baseRow, claim: winner });
  }

  // Snapshot existing claim lines for superseded/voided claims before mutating them.
  const linesByExistingClaim = new Map<string, Record<string, unknown>[]>();
  if (hasVersionsTable && toSnapshotClaimIds.size > 0) {
    const ids = [...toSnapshotClaimIds];
    await inChunks(ids, async (chunk) => {
      const rows = must(
        await db
          .from("claim_lines")
          .select("claim_id,line_no,cpt,modifiers,units,icd10,charge")
          .in("claim_id", chunk)
          .order("line_no"),
        "load replaced claim lines",
      ) as Record<string, unknown>[];
      for (const r of rows) {
        const cid = String(r["claim_id"] ?? "");
        const arr = linesByExistingClaim.get(cid) ?? [];
        arr.push({
          line_no: r["line_no"],
          cpt: r["cpt"],
          modifiers: r["modifiers"],
          units: r["units"],
          icd10: r["icd10"],
          charge: r["charge"],
        });
        linesByExistingClaim.set(cid, arr);
      }
    });
    for (const snap of existingSnapshotsToWrite) {
      const e = snap.existing;
      queueVersionRow({
        org_id: orgId,
        claim_id: snap.status === "voided" ? null : e.id,
        claim_number: e.claim_number,
        version_number: e.version_number ?? 1,
        status: snap.status,
        claim_frequency: e.claim_frequency ?? "1",
        original_ref_number: e.original_ref_number ?? null,
        dos: e.dos,
        pos: e.pos,
        provider_id: e.provider_id,
        payer_id: e.payer_id,
        patient_hash: e.patient_hash,
        total_charge: e.total_charge ?? 0,
        claim_created: e.claim_created,
        submitted_at: e.submitted_at ?? null,
        source_file_id: e.source_file_id,
        source_row: null,
        superseded_by_file_id: snap.supersededBy,
        lines: linesByExistingClaim.get(e.id) ?? [],
      });
    }
  }

  if (hasVersionsTable && versionRows.length) {
    await inChunks(versionRows, async (chunk) => {
      const res = await db.from("claim_versions").insert(chunk);
      if (res.error && res.error.code !== "23505") must(res, "insert claim_versions");
    });
  }

  if (claimsToDelete.length) {
    await inChunks(claimsToDelete, async (chunk) => {
      must(
        await db.from("claims").delete().eq("org_id", orgId).in("id", chunk),
        "delete voided claims",
      );
    });
  }

  const idByClaimNo = new Map<string, string>();
  const UPDATE_CONCURRENCY = 6;
  for (let i = 0; i < claimsToUpdate.length; i += UPDATE_CONCURRENCY) {
    const batch = claimsToUpdate.slice(i, i + UPDATE_CONCURRENCY);
    await Promise.all(
      batch.map(async (item) => {
        must(
          await db.from("claims").update(item.row).eq("id", item.id).eq("org_id", orgId),
          "update claim",
        );
        idByClaimNo.set(item.claim.claim_number, item.id);
      }),
    );
  }

  await inChunks(claimsToInsert.map((x) => x.row), async (chunk) => {
    const data = must(
      await db
        .from("claims")
        .upsert(chunk, { onConflict: "org_id,claim_number,dos" })
        .select("id,claim_number,dos"),
      "upsert claims",
    ) as { id: string; claim_number: string; dos: string }[];
    data.forEach((d) => idByClaimNo.set(d.claim_number, d.id));
  });

  const activeWinners = [
    ...claimsToUpdate.map((x) => ({ claim: x.claim, replaced: true })),
    ...claimsToInsert.map((x) => ({ claim: x.claim, replaced: false })),
  ];
  const lineByKey = new Map<string, Record<string, unknown>>(); // last row wins on duplicate claim + line
  const validLineNosByClaim = new Map<string, Set<number>>();
  for (const { claim: c, replaced } of activeWinners) {
    const claimId = idByClaimNo.get(c.claim_number);
    if (!claimId) continue;
    const lineNos = new Set<number>();
    for (const l of c.lines) {
      lineNos.add(l.line_no);
      lineByKey.set(`${claimId}|${l.line_no}`, {
        claim_id: claimId,
        org_id: orgId,
        line_no: l.line_no,
        cpt: l.cpt,
        modifiers: l.modifiers,
        units: l.units,
        icd10: l.icd10,
        charge: l.charge,
      });
    }
    if (replaced) validLineNosByClaim.set(claimId, lineNos);
  }
  const lineRows = [...lineByKey.values()];
  await inChunks(lineRows, async (chunk) => {
    must(
      await db.from("claim_lines").upsert(chunk, { onConflict: "claim_id,line_no" }),
      "upsert claim_lines",
    );
  });

  // Remove stale lines when a replacement claim has fewer lines than the superseded version.
  if (validLineNosByClaim.size > 0) {
    const replacedIds = [...validLineNosByClaim.keys()];
    const staleLineIds: string[] = [];
    await inChunks(replacedIds, async (chunk) => {
      const rows = must(
        await db.from("claim_lines").select("id,claim_id,line_no").in("claim_id", chunk),
        "check stale claim lines",
      ) as { id: string; claim_id: string; line_no: number }[];
      for (const r of rows) {
        const keep = validLineNosByClaim.get(r.claim_id);
        if (keep && !keep.has(r.line_no)) staleLineIds.push(r.id);
      }
    });
    if (staleLineIds.length) {
      await inChunks(staleLineIds, async (chunk) => {
        must(
          await db.from("claim_lines").delete().eq("org_id", orgId).in("id", chunk),
          "delete stale claim lines",
        );
      });
    }
  }

  // Record newer-version replacement notices on older 837P files processed earlier.
  if (supersededPrevFiles.size > 0) {
    for (const [prevFileId, replacedCount] of supersededPrevFiles) {
      const prevRes = await db
        .from("files")
        .select("error")
        .eq("id", prevFileId)
        .eq("org_id", orgId)
        .single();
      if (prevRes.error) continue;
      const prevErr =
        (prevRes.data as { error?: Record<string, unknown> | null } | null)?.error ?? {};
      const prevReplaced = Array.isArray(prevErr["replaced_by_newer"])
        ? (prevErr["replaced_by_newer"] as { file: string; count: number }[]).filter(
            (r) => r && r.file !== incoming.original_name,
          )
        : [];
      prevReplaced.push({ file: incoming.original_name, count: replacedCount });
      prevReplaced.sort((a, b) => a.file.localeCompare(b.file));
      const prevOverlap = Array.isArray(prevErr["source_overlap"])
        ? (prevErr["source_overlap"] as { other: string; chosen: string }[]).filter(
            (s) => s && s.other !== incoming.original_name && s.chosen !== incoming.original_name,
          )
        : undefined;
      const nextErr: Record<string, unknown> = {
        ...prevErr,
        replaced_by_newer: prevReplaced,
      };
      if (prevOverlap && prevOverlap.length > 0) nextErr["source_overlap"] = prevOverlap;
      else delete nextErr["source_overlap"];
      await db.from("files").update({ error: nextErr }).eq("id", prevFileId).eq("org_id", orgId);
    }
  }

  return { count: lineRows.length, unmatched: providers.unmatched() };
}

const isVoidedFlag = (v: string) => /^(y|yes|true|1|void|voided)$/i.test(v.trim());

export function chargePaymentRowsToRecords(
  rows: string[][],
  map: Mapping,
  firstDataRow: number,
  errors: RowError[],
): { claims: ClaimRecord[]; payments: PaymentRecord[] } {
  const get = (r: string[], f: string) => (map[f] !== undefined ? (r[map[f]] ?? "").trim() : "");
  const claims = new Map<string, ClaimRecord>();
  const payments: PaymentRecord[] = [];
  rows.forEach((r, i) => {
    const rowNo = firstDataRow + i + 1;
    if (r.every((c) => !String(c).trim())) return;
    const claimNo = get(r, "claim_number");
    const cpt = get(r, "cpt").toUpperCase();
    const payer = get(r, "payer");
    const providerName = get(r, "provider_name");
    if (
      isTotalLabel(claimNo) ||
      isTotalLabel(cpt) ||
      isTotalLabel(payer) ||
      isTotalLabel(providerName) ||
      ((!claimNo || !/^[A-Z0-9]{5}$/.test(cpt)) && r.some((c) => isTotalLabel(String(c ?? ""))))
    )
      return;
    if (isVoidedFlag(get(r, "claim_voided"))) return;
    const dos =
      parseDate(get(r, "dos")) ?? parseDate(get(r, "dos_start")) ?? parseDate(get(r, "dos_end"));
    const charge = parseMoney(get(r, "charge"));
    const lineNo =
      map.line_no === undefined
        ? (claims.get(`${claimNo}|${dos}`)?.lines.length ?? 0) + 1
        : parseInt(get(r, "line_no"), 10);
    const acct = get(r, "patient_account");
    if (!claimNo) return errors.push({ row: rowNo, reason: "Missing claim number" });
    if (!dos) return errors.push({ row: rowNo, reason: "Missing or invalid date of service" });
    if (!/^[A-Z0-9]{5}$/.test(cpt))
      return errors.push({ row: rowNo, reason: "Invalid CPT/HCPCS code" });
    if (charge === null || Number.isNaN(charge))
      return errors.push({ row: rowNo, reason: "Invalid charge amount" });
    if (!Number.isFinite(lineNo)) return errors.push({ row: rowNo, reason: "Invalid line number" });
    const key = `${claimNo}|${dos}`;
    if (!claims.has(key)) {
      claims.set(key, {
        row: rowNo,
        claim_number: claimNo,
        dos,
        acct: "",
        patient_name: "",
        patient_key: acct || `claim:${claimNo}`,
        rendering_npi: get(r, "rendering_npi"),
        provider_name: providerName,
        payer,
        payer_id_edi: normalizePayerId(get(r, "payer_id")),
        financial_class: normalizeFinancialClass(get(r, "financial_class")).financialClass,
        pos: get(r, "pos"),
        created: parseDate(get(r, "claim_created")),
        lines: [],
      });
    }
    const units = parseFloat(get(r, "units") || "1");
    const claim = claims.get(key);
    if (!claim) return;
    const codes = (field: string) =>
      [
        ...new Set(
          [field, ...Array.from({ length: 4 }, (_, n) => `${field}_${n + 1}`)].flatMap((f) =>
            splitCodes(get(r, f)),
          ),
        ),
      ].join(";");
    claim.lines.push({
      line_no: lineNo,
      cpt,
      modifiers: [...new Set(splitCodes([get(r, "modifiers"), codes("modifier")].join(";")))],
      units: Number.isFinite(units) ? units : 1,
      icd10: normIcd(codes("icd10")),
      charge,
    });

    if (map.paid === undefined) return;
    const paid = parseMoney(get(r, "paid"));
    const patientResp = parseMoney(get(r, "patient_resp"));
    const paymentAllowed = parseMoney(get(r, "allowed"));
    const feeSchedAllowed = parseMoney(get(r, "fee_schedule_allowed"));
    const contractualAdj = parseMoney(get(r, "contractual_adj"));
    const payerWithheld = parseMoney(get(r, "payer_withheld"));
    const writeoffAdj = parseMoney(get(r, "writeoff_adj"));
    const refund = parseMoney(get(r, "refund"));
    const status = get(r, "claim_status") || null;
    const parsedCas = parseCasCodes(get(r, "carc"), get(r, "group_code"));
    if (paid !== null && Number.isNaN(paid))
      return errors.push({ row: rowNo, reason: "Invalid paid amount" });
    const nonZero = (n: number | null) => n !== null && !Number.isNaN(n) && n !== 0;
    const hasPaymentActivity =
      nonZero(paid) ||
      nonZero(patientResp) ||
      nonZero(paymentAllowed) ||
      nonZero(contractualAdj) ||
      nonZero(payerWithheld) ||
      nonZero(writeoffAdj) ||
      nonZero(refund) ||
      Boolean(status) ||
      parsedCas.carcs.length > 0;
    if (!hasPaymentActivity) return;
    const cleanNum = (n: number | null) => (n !== null && !Number.isNaN(n) ? n : null);
    const cleanPaid = cleanNum(paid) ?? 0;
    const cleanPr = cleanNum(patientResp) ?? 0;
    const cleanAllowed =
      cleanNum(paymentAllowed) ??
      (cleanPaid !== 0 || cleanPr !== 0 ? round2(cleanPaid + cleanPr) : null);
    const adjustments: { group: string; carc: string; amount: number; kind?: string }[] = [];
    if (nonZero(contractualAdj))
      adjustments.push({ group: "CO", carc: "45", amount: contractualAdj! });
    if (nonZero(payerWithheld))
      adjustments.push({ group: "OA", carc: "", kind: "payer_withheld", amount: payerWithheld! });
    if (nonZero(writeoffAdj))
      adjustments.push({ group: "OA", carc: "", kind: "writeoff_adjustment", amount: writeoffAdj! });
    if (nonZero(refund))
      adjustments.push({ group: "OA", carc: "", kind: "refund", amount: refund! });
    if (nonZero(feeSchedAllowed))
      adjustments.push({
        group: "INFO",
        carc: "",
        kind: "fee_schedule_allowed",
        amount: feeSchedAllowed!,
      });
    payments.push({
      row: rowNo,
      claim_number: claimNo,
      line_no: lineNo,
      cpt,
      payer: payer || null,
      billed: charge,
      allowed: cleanAllowed,
      paid: cleanPaid,
      patient_resp: cleanPr,
      cas_adjustments: adjustments,
      group: parsedCas.group,
      carcs: parsedCas.carcs,
      pr_carcs: [],
      rarc: splitCodes(get(r, "rarc")),
      status,
      posting_date: parseDate(get(r, "posting_date")),
      posted_by_name: get(r, "posted_by_name").slice(0, 200) || null,
      posting_reason: get(r, "posting_reason").slice(0, 1000) || null,
      check_date: parseDate(get(r, "check_date")),
      check_number: get(r, "check_number") || null,
    });
  });
  return { claims: [...claims.values()], payments };
}

export function chargeRowsToClaims(
  rows: string[][],
  map: Mapping,
  firstDataRow: number,
  errors: RowError[],
): ClaimRecord[] {
  return chargePaymentRowsToRecords(rows, map, firstDataRow, errors).claims;
}

export function paymentRowsToRecords(
  rows: string[][],
  map: Mapping,
  firstDataRow: number,
  errors: RowError[],
): PaymentRecord[] {
  const get = (r: string[], f: string) => (map[f] !== undefined ? (r[map[f]] ?? "").trim() : "");
  const out: PaymentRecord[] = [];
  rows.forEach((r, i) => {
    const rowNo = firstDataRow + i + 1;
    if (r.every((c) => !String(c).trim())) return;
    const claimNo = get(r, "claim_number");
    if (
      isTotalLabel(claimNo) ||
      isTotalLabel(get(r, "payer")) ||
      (!claimNo && r.some((c) => isTotalLabel(String(c ?? ""))))
    )
      return;
    const paid = parseMoney(get(r, "paid"));
    if (paid === null || Number.isNaN(paid))
      return errors.push({ row: rowNo, reason: "Invalid paid amount" });
    const lineNo = parseInt(get(r, "line_no"), 10);
    const parsedCas = parseCasCodes(get(r, "carc"), get(r, "group_code"));
    const adjAmt = parseMoney(get(r, "adjustment_amount")) ?? parseMoney(get(r, "contractual_adj"));
    const casAdjustments =
      adjAmt !== null
        ? parsedCas.carcs.length
          ? [{ group: parsedCas.group ?? "", carc: parsedCas.carcs.length === 1 ? parsedCas.carcs[0] ?? "" : "", amount: adjAmt }]
          : [{ group: parsedCas.group ?? "", carc: "", amount: adjAmt }]
        : undefined;
    out.push({
      row: rowNo,
      claim_number: claimNo,
      line_no: Number.isFinite(lineNo) ? lineNo : null,
      cpt: get(r, "cpt").toUpperCase() || null,
      payer: get(r, "payer") || null,
      payer_id_edi: normalizePayerId(get(r, "payer_id")),
      financial_class: normalizeFinancialClass(get(r, "financial_class")).financialClass,
      billed: parseMoney(get(r, "billed")),
      allowed: parseMoney(get(r, "allowed")),
      paid,
      patient_resp: parseMoney(get(r, "patient_resp")),
      adjustment_amount: adjAmt,
      ...(casAdjustments ? { cas_adjustments: casAdjustments } : {}),
      group: parsedCas.group,
      carcs: parsedCas.carcs,
      pr_carcs: splitCodes(get(r, "pr_carc")),
      rarc: splitCodes(get(r, "rarc")),
      status: get(r, "claim_status") || null,
      posting_date: parseDate(get(r, "posting_date")),
      posted_by_name: get(r, "posted_by_name").slice(0, 200) || null,
      posting_reason: get(r, "posting_reason").slice(0, 1000) || null,
      check_date: parseDate(get(r, "check_date")),
      check_number: get(r, "check_number") || null,
    });
  });
  return out;
}

async function loadUploadSources(db: SupabaseClient, orgId: string) {
  const sources = new Map<string, UploadSource>();
  for (let from = 0; ; from += 1000) {
    const rows = must(
      await db
        .from("files")
        .select("id,original_name,detected_type")
        .eq("org_id", orgId)
        .order("id")
        .range(from, from + 999),
      "load upload sources",
    ) as UploadSource[];
    for (const row of rows) sources.set(row.id, row);
    if (rows.length < 1000) return sources;
  }
}

type LineRef = {
  id: string;
  claim_id: string;
  line_no: number;
  payer_id: string | null;
  cpt: string;
  charge: number;
};
type LineIndex = { byLine: Map<string, LineRef>; byCpt: Map<string, LineRef[]> };
async function loadLineIndex(db: SupabaseClient, orgId: string): Promise<LineIndex> {
  const byLine: LineIndex["byLine"] = new Map(),
    byCpt: LineIndex["byCpt"] = new Map();
  for (let from = 0; ; from += 1000) {
    const data = must(
      await db
        .from("claim_lines")
        .select("id,claim_id,line_no,cpt,charge,claims!inner(claim_number,payer_id)")
        .eq("org_id", orgId)
        .order("id")
        .range(from, from + 999),
      "load claim lines",
    ) as unknown as {
      id: string;
      claim_id: string;
      line_no: number;
      cpt: string;
      charge: number;
      claims: { claim_number: string; payer_id: string | null };
    }[];
    for (const d of data) {
      const v: LineRef = {
        id: d.id,
        claim_id: d.claim_id,
        line_no: d.line_no,
        payer_id: d.claims.payer_id,
        cpt: d.cpt,
        charge: Number(d.charge),
      };
      byLine.set(`${d.claims.claim_number}|${d.line_no}`, v);
      const k = `${d.claims.claim_number}|${d.cpt}`;
      byCpt.set(k, [...(byCpt.get(k) ?? []), v]);
    }
    if (data.length < 1000) break;
  }
  return { byLine, byCpt };
}

type ExistingRemit = {
  claim_line_id: string;
  source_file_id: string | null;
  claim_status_code: string | null;
  billed: number | null;
  allowed: number | null;
  paid: number | null;
  patient_resp: number | null;
  check_date: string | null;
  check_number: string | null;
  adjustments?: { group?: string | null; carc?: string | null; amount?: number | null }[] | null;
};
const toNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? round2(n) : null;
};
const isReversalRecord = (r: PaymentRecord) =>
  (r.status ?? "").trim() === "22" || (r.paid !== null && r.paid < 0);
/** Resubmitted-claim $0 OA-23 carry-forward line ("already adjudicated on prior check"). */
const isPriorAdjudicationCarryForward = (r: PaymentRecord): boolean => {
  if (isReversalRecord(r)) return false;
  if ((r.paid ?? 0) !== 0 || (r.allowed ?? 0) !== 0 || (r.patient_resp ?? 0) !== 0) return false;
  if ((r.status ?? "").trim() === "4") return false;
  const nonPr = (r.cas_adjustments ?? []).filter(
    (a) => String(a.group ?? "").toUpperCase() !== "PR" && a.carc,
  );
  if (nonPr.length > 0) {
    return nonPr.every((a) => String(a.group ?? "").toUpperCase() === "OA" && a.carc === "23");
  }
  return (
    (r.group ?? "").toUpperCase() === "OA" &&
    r.carcs.length > 0 &&
    r.carcs.every((c) => c === "23")
  );
};
const isExistingPriorAdjPlaceholder = (ex: ExistingRemit | undefined): boolean => {
  if (!ex) return false;
  if ((ex.paid ?? 0) !== 0 || (ex.allowed ?? 0) !== 0 || (ex.patient_resp ?? 0) !== 0) return false;
  const st = (ex.claim_status_code ?? "").trim();
  if (st === "4" || st === "22") return false;
  const adj = ex.adjustments ?? [];
  if (!adj.length) return false;
  return adj.every((a) => String(a.group ?? "").toUpperCase() === "OA" && String(a.carc ?? "") === "23");
};
const sumPaymentField = (
  list: PaymentRecord[],
  field: "paid" | "allowed" | "patient_resp",
): number | null => {
  let seen = false,
    total = 0;
  for (const item of list) {
    const v = item[field];
    if (v !== null) {
      seen = true;
      total += v;
    }
  }
  return seen ? round2(total) : null;
};

/** Remits + denials from payment detail or 835; returns "waiting" when charges are not loaded yet. */
export async function applyPayments(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  recs: PaymentRecord[],
  errors: RowError[],
  overlap: Map<string, string>,
) {
  const idx = await loadLineIndex(db, orgId);
  if (idx.byLine.size === 0) return "waiting" as const;
  const sources = await loadUploadSources(db, orgId);
  const incoming = sources.get(fileId);
  if (!incoming) throw new Error("SOURCE_NOT_FOUND");
  const existingRemits = new Map<string, ExistingRemit>();
  for (let from = 0; ; from += 1000) {
    const rows = must(
      await db
        .from("remits")
        .select(
          "claim_line_id,source_file_id,claim_status_code,billed,allowed,paid,patient_resp,check_date,check_number,adjustments",
        )
        .eq("org_id", orgId)
        .order("id")
        .range(from, from + 999),
      "load payment sources",
    ) as Record<string, unknown>[];
    for (const row of rows) {
      const id = String(row["claim_line_id"] ?? "");
      if (!id) continue;
      existingRemits.set(id, {
        claim_line_id: id,
        source_file_id: row["source_file_id"] ? String(row["source_file_id"]) : null,
        claim_status_code: row["claim_status_code"] ? String(row["claim_status_code"]) : null,
        billed: toNum(row["billed"]),
        allowed: toNum(row["allowed"]),
        paid: toNum(row["paid"]),
        patient_resp: toNum(row["patient_resp"]),
        check_date: row["check_date"] ? String(row["check_date"]) : null,
        check_number: row["check_number"] ? String(row["check_number"]) : null,
        adjustments: Array.isArray(row["adjustments"])
          ? (row["adjustments"] as { group?: string | null; carc?: string | null; amount?: number | null }[])
          : null,
      });
    }
    if (rows.length < 1000) break;
  }
  const payerId = await payerResolver(db, orgId);
  const usedByClp = new Map<number, Set<string>>();
  const grouped = new Map<string, { line: LineRef; records: PaymentRecord[] }>();
  for (const r of recs) {
    const clpKey = r.clp_index ?? 0;
    let used = usedByClp.get(clpKey);
    if (!used) {
      used = new Set<string>();
      usedByClp.set(clpKey, used);
    }
    let line = r.line_no !== null ? idx.byLine.get(`${r.claim_number}|${r.line_no}`) : undefined;
    if (line && r.cpt && line.cpt !== r.cpt) line = undefined;
    if (!line && r.cpt)
      line = (idx.byCpt.get(`${r.claim_number}|${r.cpt}`) ?? []).find((l) => !used.has(l.id));
    if (!line) {
      errors.push({ row: r.row, reason: "No matching charge line (claim # + line # or CPT)" });
      continue;
    }
    used.add(line.id);
    const entry = grouped.get(line.id);
    if (entry) entry.records.push(r);
    else grouped.set(line.id, { line, records: [r] });
  }
  const remitsBy = new Map<string, Record<string, unknown>>(),
    denialsBy = new Map<string, Record<string, unknown>>(),
    lineUpdatesBy = new Map<string, Record<string, unknown>>(),
    clearedOa23Ids = new Set<string>();
  for (const { line, records: rawRecords } of grouped.values()) {
    const rawHasReversal = rawRecords.some(isReversalRecord);
    const nonCarryForward = rawRecords.filter((r) => !isPriorAdjudicationCarryForward(r));
    const records =
      !rawHasReversal &&
      rawRecords.length > 1 &&
      nonCarryForward.some((r) => (r.paid ?? 0) > 0 || (r.allowed ?? 0) > 0)
        ? nonCarryForward
        : rawRecords;
    const firstRec = records[0],
      lastRec = records[records.length - 1];
    if (!firstRec || !lastRec) continue;
    const existing = existingRemits.get(line.id);
    const previous = sources.get(existing?.source_file_id ?? "");
    const chosen = chooseUploadSource(incoming, previous);
    const sameTierExisting = Boolean(
      existing &&
        existing.source_file_id &&
        existing.source_file_id !== fileId &&
        previous &&
        (previous.detected_type === "835") === (incoming.detected_type === "835"),
    );
    const hasReversal = records.some(isReversalRecord);
    const nonReversals = records.filter((r) => !isReversalRecord(r));
    const allCarryForward = !hasReversal && records.every(isPriorAdjudicationCarryForward);
    const existingHasAdjudication = Boolean(
      existing && ((existing.paid ?? 0) > 0 || (existing.allowed ?? 0) > 0),
    );
    // A resubmitted claim's $0 OA-23 carry-forward line must not overwrite an already-adjudicated check.
    if (sameTierExisting && allCarryForward && existingHasAdjudication) {
      continue;
    }
    const replacingOa23Placeholder = Boolean(
      sameTierExisting &&
        isExistingPriorAdjPlaceholder(existing) &&
        !allCarryForward &&
        records.some((r) => (r.paid ?? 0) > 0 || (r.allowed ?? 0) > 0),
    );
    const incomingDate =
      records
        .map((r) => r.check_date)
        .filter((d): d is string => Boolean(d))
        .sort()
        .at(-1) ?? null;
    if (
      previous &&
      previous.id !== fileId &&
      !hasReversal &&
      !replacingOa23Placeholder &&
      (!sameTierExisting || !incomingDate || !existing?.check_date || incomingDate === existing.check_date)
    ) {
      overlap.set(previous.original_name, chosen.original_name);
    }
    if (chosen.id !== fileId) continue;
    let paid: number | null = null;
    let allowed: number | null = null;
    let patientResp: number | null = null;
    let win: PaymentRecord = lastRec;
    let sourceFileId = fileId;
    let checkDate = lastRec.check_date;
    let checkNumber = lastRec.check_number;
    let status = lastRec.status;
    if (
      sameTierExisting &&
      existing?.check_date &&
      incomingDate &&
      incomingDate < existing.check_date &&
      !replacingOa23Placeholder
    ) {
      // An older 835 must not overwrite a newer 835; only net once into an un-netted newer standalone reversal.
      if (existing.claim_status_code === "22" && (existing.paid ?? 0) < 0 && !hasReversal) {
        const incPaid = sumPaymentField(records, "paid") ?? 0;
        const incAllowed = sumPaymentField(records, "allowed");
        const incPr = sumPaymentField(records, "patient_resp") ?? 0;
        paid = round2((existing.paid ?? 0) + incPaid);
        allowed =
          existing.allowed !== null || incAllowed !== null
            ? round2((existing.allowed ?? 0) + (incAllowed ?? 0))
            : null;
        patientResp = round2((existing.patient_resp ?? 0) + incPr);
        sourceFileId = existing.source_file_id ?? fileId;
        checkDate = existing.check_date;
        checkNumber = existing.check_number;
        status = "22";
      } else {
        continue;
      }
    } else if (!hasReversal) {
      win = lastRec;
      paid = records.length === 1 ? win.paid : sumPaymentField(records, "paid");
      allowed = records.length === 1 ? win.allowed : sumPaymentField(records, "allowed");
      patientResp =
        records.length === 1 ? win.patient_resp : sumPaymentField(records, "patient_resp");
      checkDate = win.check_date;
      checkNumber = win.check_number;
      status = win.status;
    } else if (sameTierExisting && existing) {
      const deltaPaid = sumPaymentField(records, "paid") ?? 0;
      const deltaAllowed = sumPaymentField(records, "allowed");
      const deltaPr = sumPaymentField(records, "patient_resp") ?? 0;
      paid = round2((existing.paid ?? 0) + deltaPaid);
      allowed =
        existing.allowed !== null || deltaAllowed !== null
          ? round2((existing.allowed ?? 0) + (deltaAllowed ?? 0))
          : null;
      patientResp = round2((existing.patient_resp ?? 0) + deltaPr);
      const lastNonRev = nonReversals[nonReversals.length - 1];
      win = lastNonRev && !(isReversalRecord(lastRec) && paid === 0) ? lastNonRev : lastRec;
      checkDate = win.check_date ?? incomingDate;
      checkNumber = win.check_number;
      status = win.status;
    } else if (nonReversals.length === 0) {
      win = lastRec;
      if (existing && existing.source_file_id === fileId) {
        // Replaying a standalone reversal from the same file keeps the already-netted amounts.
        paid = existing.paid;
        allowed = existing.allowed;
        patientResp = existing.patient_resp;
      } else {
        paid = sumPaymentField(records, "paid");
        allowed = sumPaymentField(records, "allowed");
        patientResp = sumPaymentField(records, "patient_resp");
      }
      checkDate = win.check_date;
      checkNumber = win.check_number;
      status = win.status;
    } else {
      const totalPaid = sumPaymentField(records, "paid");
      const useFullSum = !isReversalRecord(firstRec) && (totalPaid ?? 0) >= 0;
      const active = useFullSum ? records : nonReversals;
      paid = sumPaymentField(active, "paid");
      allowed = sumPaymentField(active, "allowed");
      patientResp = sumPaymentField(active, "patient_resp");
      const lastNonRev = nonReversals[nonReversals.length - 1] ?? lastRec;
      win = isReversalRecord(lastRec) && paid === 0 ? lastRec : lastNonRev;
      checkDate = win.check_date ?? incomingDate;
      checkNumber = win.check_number;
      status = win.status;
    }
    const billed =
      win.billed !== null && win.billed > 0
        ? win.billed
        : existing?.billed !== null && (existing?.billed ?? 0) > 0
          ? (existing?.billed ?? line.charge)
          : line.charge;
    const pId =
      win.payer || win.payer_id_edi
        ? await payerId(win.payer ?? "", {
            payerIdEdi: win.payer_id_edi ?? null,
            financialClass: win.financial_class ?? null,
          })
        : line.payer_id;
    const adjustments = win.cas_adjustments?.length
      ? win.cas_adjustments
      : [
          ...win.carcs.map((c) => ({
            group: win.group,
            carc: c,
            amount: c === "45" && allowed != null ? round2(billed - allowed) : null,
          })),
          ...win.pr_carcs.map((c) => ({ group: "PR", carc: c, amount: patientResp })),
        ];
    const nonPrAdjSum = adjustments
      .filter((a) => String(a.group ?? "").toUpperCase() !== "PR" && typeof a.amount === "number")
      .reduce((s, a) => s + Number(a.amount), 0);
    const hasNonPrAdj = adjustments.some(
      (a) => String(a.group ?? "").toUpperCase() !== "PR" && typeof a.amount === "number",
    );
    const adjustmentAmount =
      win.adjustment_amount != null
        ? round2(win.adjustment_amount)
        : hasNonPrAdj
          ? round2(nonPrAdjSum)
          : null;
    remitsBy.set(line.id, {
      org_id: orgId,
      claim_line_id: line.id,
      source_file_id: sourceFileId,
      payer_id: pId,
      ...(win.remitted_modifiers ? { remitted_modifiers: win.remitted_modifiers } : {}),
      claim_status_code: status,
      billed,
      allowed,
      paid,
      patient_resp: patientResp,
      adjustments,
      adjustment_amount: adjustmentAmount,
      rarc: win.rarc,
      check_date: checkDate,
      check_number: checkNumber,
      ...(win.posting_date ? { posting_date: win.posting_date } : {}),
      ...(win.posted_by_name ? { posted_by_name: win.posted_by_name } : {}),
      ...(win.posting_reason ? { posting_reason: win.posting_reason } : {}),
    });
    lineUpdatesBy.set(line.id, {
      id: line.id,
      claim_id: line.claim_id,
      org_id: orgId,
      line_no: line.line_no,
      cpt: line.cpt,
      charge: line.charge,
      allowed,
      paid,
      carc: [...win.carcs, ...win.pr_carcs],
      rarc: win.rarc,
    });
    if (isDenied(paid, win.carcs, status)) {
      const primaryCarcs = win.carcs.length ? win.carcs : win.pr_carcs;
      const denialGroup = win.group ?? (win.pr_carcs.length ? "PR" : null);
      const denialCarc =
        win.carcs.find((c) => !NON_DENIAL_CARC.has(c)) ??
        win.carcs[0] ??
        win.pr_carcs.find((c) => !NON_DENIAL_CARC.has(c)) ??
        win.pr_carcs[0] ??
        null;
      denialsBy.set(line.id, {
        org_id: orgId,
        claim_line_id: line.id,
        payer_id: pId,
        group_code: denialGroup,
        carc: denialCarc,
        rarc: win.rarc,
        category: denialCategory(primaryCarcs),
        denied_amount: billed,
        denial_date: checkDate,
        source_file_id: sourceFileId,
        appeal_deadline: checkDate ? addDays(checkDate, 90) : null,
      });
    } else if (replacingOa23Placeholder) {
      clearedOa23Ids.add(line.id);
    }
  }
  const remits = [...remitsBy.values()],
    denials = [...denialsBy.values()],
    lineUpdates = [...lineUpdatesBy.values()];
  await inChunks(remits, async (c) => {
    const res = await db.from("remits").upsert(c, { onConflict: "claim_line_id" });
    if (
      res.error &&
      (res.error.code === "PGRST204" || res.error.code === "42703") &&
      /adjustment_amount/i.test(res.error.message ?? "")
    ) {
      const fallback = c.map(({ adjustment_amount: _ignored, ...rest }) => rest);
      must(await db.from("remits").upsert(fallback, { onConflict: "claim_line_id" }), "upsert remits");
    } else {
      must(res, "upsert remits");
    }
  });
  await inChunks(denials, async (c) => {
    must(await db.from("denials").upsert(c, { onConflict: "claim_line_id" }), "upsert denials");
  });
  if (clearedOa23Ids.size > 0) {
    const denialsTable = db.from("denials") as unknown as {
      delete?: () => {
        eq: (c: string, v: string) => {
          eq: (c: string, v: string) => {
            eq: (c: string, v: string) => {
              in: (
                c: string,
                v: string[],
              ) => Promise<{ data: unknown; error: { message: string; code?: string | null } | null }>;
            };
          };
        };
      };
    };
    if (typeof denialsTable.delete === "function") {
      await inChunks([...clearedOa23Ids], async (chunk) => {
        must(
          await denialsTable
            .delete!()
            .eq("org_id", orgId)
            .eq("group_code", "OA")
            .eq("carc", "23")
            .in("claim_line_id", chunk),
          "clear stale OA-23 denials",
        );
      });
    }
  }
  // one bulk write per chunk instead of one request per line (large 835s took over 30 seconds)
  await inChunks(lineUpdates, async (c) => {
    must(await db.from("claim_lines").upsert(c, { onConflict: "id" }), "update claim lines");
  });
  return remits.length;
}

async function writeDenialReport(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  rows: string[][],
  map: Mapping,
  errors: RowError[],
  firstDataRow: number,
) {
  const get = (r: string[], f: string) => (map[f] !== undefined ? (r[map[f]] ?? "").trim() : "");
  const idx = await loadLineIndex(db, orgId);
  if (idx.byLine.size === 0) return "waiting" as const;
  const payerId = await payerResolver(db, orgId);
  const existing = new Set<string>();
  for (let from = 0; ; from += 1000) {
    // denials from 835 / payment detail win (more detail)
    const d = must(
      await db
        .from("denials")
        .select("claim_line_id")
        .eq("org_id", orgId)
        .is("source_file_id", null)
        .range(from, from + 999),
      "load denials",
    ) as { claim_line_id: string }[];
    d.forEach((x) => existing.add(x.claim_line_id));
    if (d.length < 1000) break;
  }
  const out = new Map<string, Record<string, unknown>>();
  rows.forEach((r, i) => {
    const rowNo = firstDataRow + i + 1;
    if (r.every((c) => !String(c).trim())) return;
    const claimNo = get(r, "claim_number");
    if (
      isTotalLabel(claimNo) ||
      isTotalLabel(get(r, "payer")) ||
      (!claimNo && r.some((c) => isTotalLabel(String(c ?? ""))))
    )
      return;
    let line = idx.byLine.get(`${claimNo}|${parseInt(get(r, "line_no"), 10)}`);
    if (!line && get(r, "cpt"))
      line = (idx.byCpt.get(`${claimNo}|${get(r, "cpt").toUpperCase()}`) ?? [])[0];
    if (!line)
      return errors.push({ row: rowNo, reason: "No matching charge line (claim # + line #)" });
    if (existing.has(line.id)) return;
    const parsedCas = parseCasCodes(get(r, "denial_code"), get(r, "group_code"));
    const amt = parseMoney(get(r, "amount"));
    const date = parseDate(get(r, "denial_date"));
    out.set(line.id, {
      org_id: orgId,
      claim_line_id: line.id,
      payer_id: line.payer_id,
      source_file_id: fileId,
      group_code: parsedCas.group || "CO",
      carc: parsedCas.carcs[0] ?? null,
      rarc: splitCodes(get(r, "rarc")),
      category: denialCategory(parsedCas.carcs),
      denied_amount: amt !== null && !Number.isNaN(amt) ? amt : line.charge,
      denial_date: date,
      appeal_deadline: parseDate(get(r, "appeal_deadline")) ?? (date ? addDays(date, 90) : null),
    });
  });
  void payerId;
  const list = [...out.values()];
  await inChunks(list, async (c) => {
    must(await db.from("denials").upsert(c, { onConflict: "claim_line_id" }), "upsert denials");
  });
  return list.length;
}

async function writeArAging(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  rows: string[][],
  map: Mapping,
  errors: RowError[],
  firstDataRow: number,
) {
  const get = (r: string[], f: string) => (map[f] !== undefined ? (r[map[f]] ?? "").trim() : "");
  const payerId = await payerResolver(db, orgId);
  const out = new Map<string, Record<string, unknown>>();
  const buckets: [string, string][] = [
    ["b0_30", "0-30"],
    ["b31_60", "31-60"],
    ["b61_90", "61-90"],
    ["b91_120", "91-120"],
    ["b120", "120+"],
  ];
  const allWideBucketsMapped = buckets.every(([f]) => map[f] !== undefined);
  const hasClaimCol = map.claim_number !== undefined;
  let lastPayer = "";
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.every((c) => !String(c).trim())) continue;
    const rawPayer = get(r, "payer");
    const claimNo = get(r, "claim_number");
    const dos = get(r, "dos");
    const daysOut = get(r, "days_outstanding");
    if (
      isTotalLabel(rawPayer) ||
      isTotalLabel(claimNo) ||
      r.some((c) => isTotalLabel(String(c ?? "")))
    )
      continue;
    // In claim-level aging reports (e.g. eCW 31.09), rows without claim/DOS/aging days are payer subtotals.
    if (hasClaimCol && !claimNo && !dos && !daysOut) continue;
    const payer = rawPayer || (hasClaimCol && claimNo ? lastPayer : "");
    if (!payer) continue;
    if (rawPayer) lastPayer = rawPayer;
    const asOf = parseDate(get(r, "as_of")) ?? new Date().toISOString().slice(0, 10);
    const pId = await payerId(payer, {
      payerIdEdi: normalizePayerId(get(r, "payer_id")),
      financialClass: normalizeFinancialClass(get(r, "financial_class")).financialClass,
    });
    const hasNumericBucket =
      allWideBucketsMapped &&
      buckets.some(([f]) => {
        const n = parseMoney(get(r, f));
        return n !== null && !Number.isNaN(n);
      });
    const longFormat =
      !hasNumericBucket &&
      map.balance !== undefined &&
      (map.days_outstanding !== undefined || map.aging_bucket !== undefined);
    if (longFormat) {
      const bal = parseMoney(get(r, "balance"));
      const label = agingBucket(get(r, "aging_bucket"), get(r, "days_outstanding"));
      if (bal === null || Number.isNaN(bal) || !label) {
        errors.push({ row: firstDataRow + i + 1, reason: "Invalid aging balance or bucket" });
        continue;
      }
      const key = `${asOf}|${pId}|${label}`;
      const previous = out.get(key);
      out.set(key, {
        org_id: orgId,
        as_of: asOf,
        payer_id: pId,
        bucket: label,
        balance: Math.round((Number(previous?.balance ?? 0) + bal) * 100) / 100,
        source_file_id: fileId,
      });
      continue;
    }
    for (const [f, label] of buckets) {
      const rawVal = get(r, f);
      const bal =
        hasNumericBucket && (rawVal === "" || rawVal === "-") ? 0 : parseMoney(rawVal);
      if (bal === null || Number.isNaN(bal)) {
        errors.push({ row: firstDataRow + i + 1, reason: `Invalid ${label} balance` });
        continue;
      }
      const key = `${asOf}|${pId}|${label}`;
      const previous = out.get(key);
      out.set(key, {
        org_id: orgId,
        as_of: asOf,
        payer_id: pId,
        bucket: label,
        balance: Math.round((Number(previous?.balance ?? 0) + bal) * 100) / 100,
        source_file_id: fileId,
      });
    }
  }
  const list = [...out.values()];
  if (list.length)
    must(
      await db.from("ar_snapshots").upsert(list, { onConflict: "org_id,as_of,payer_id,bucket" }),
      "upsert ar_snapshots",
    );
  return list.length;
}

export function rejectionRowsToRecords(rows: string[][], map: Mapping, first: number, errors: RowError[]): AcknowledgementRecord[] {
  const get = (r: string[], f: string) => map[f] === undefined ? "" : (r[map[f]] ?? "").trim();
  const out: AcknowledgementRecord[] = [];
  for (const [i,r] of rows.entries()) {
    const key = get(r,"claim_number");
    if (!key || isTotalLabel(key) || isExampleRow(r)) continue;
    const rawStatus = get(r,"rejection_status").toLowerCase();
    const status = /^(fixed|resolved|resubmitted|corrected|corrected\s*&\s*resubmitted|closed)$/.test(rawStatus) ? "fixed" : /^(accepted|approved)$/.test(rawStatus) ? "accepted" : /^(open|rejected|pending|unresolved)$/.test(rawStatus) ? "open" : null;
    const code = get(r,"rejection_code").toUpperCase();
    const rawDays = get(r,"resolution_days");
    const days = rawDays ? Number(rawDays) : null;
    if (!status || !/^[A-Z0-9*:/ -]{1,40}$/.test(code) || (days !== null && (!Number.isFinite(days) || days < 0))) { errors.push({row:first+i+1,reason:"Invalid rejection status, code or days"}); continue; }
    out.push({ row:first+i+1, claim_key:key, scope:"claim", status, code, reason:rejectionReason(code,get(r,"rejection_reason")), rejected_at:parseDate(get(r,"rejected_at")), submitted_at:parseDate(get(r,"submitted_at")), resubmitted_at:parseDate(get(r,"resubmitted_at")), accepted_at:null, resolution_days:days, payer:get(r,"payer") || null, payer_id:get(r,"payer_id") || null, patient_account:get(r,"patient_account") || null, billed:parseMoney(get(r,"billed")) });
  }
  return out;
}

async function supplementalUploadEnabled(db: SupabaseClient, orgId: string) {
  const enabled = await db.rpc("_supplemental_enabled", { p_org: orgId });
  if (enabled.error?.code === "PGRST202") return false;
  if (enabled.error) throw new Error("SUPPLEMENTAL_GATE_CHECK_FAILED");
  return enabled.data === true && Boolean(Deno.env.get("PHI_SALT"));
}

async function requireSupplementalUpload(db: SupabaseClient, orgId: string) {
  if (!await supplementalUploadEnabled(db, orgId)) throw new Error("Rejection and patient A/R uploads are not enabled for this practice yet.");
}

export async function writeRejections(db: SupabaseClient, orgId: string, fileId: string, records: AcknowledgementRecord[]) {
  await requireSupplementalUpload(db,orgId);
  const claims = new Map<string,string>();
  await inChunks([...new Set(records.filter(r=>r.scope==="claim").map(r=>r.claim_key))], async keys => {
    const data = must(await db.from("claims").select("id,claim_number").eq("org_id",orgId).in("claim_number",keys), "match rejection claims") as {id:string;claim_number:string}[];
    for (const c of data) claims.set(c.claim_number,c.id);
  });
  const out = [];
  for (const r of records) out.push({org_id:orgId,source_file_id:fileId,source_row:r.row,claim_id:claims.get(r.claim_key) ?? null,claim_key_hash:await hashSupplementalIdentity(orgId,r.claim_key,"claim"),scope:r.scope,status:r.status,rejection_code:r.code,reason_category:r.reason,rejected_at:r.rejected_at,submitted_at:r.submitted_at,resubmitted_at:r.resubmitted_at,accepted_at:r.accepted_at,reported_days:r.resolution_days});
  await inChunks(out,async rows=>{must(await db.from("rejection_events").upsert(rows,{onConflict:"org_id,source_file_id,source_row"}),"save rejection events");});
  return out.length;
}

export async function writePatientAr(db: SupabaseClient, orgId: string, fileId: string, rows: string[][], map: Mapping, errors: RowError[], first: number) {
  await requireSupplementalUpload(db,orgId);
  const get=(r:string[],f:string)=>map[f]===undefined?"":(r[map[f]]??"").trim();
  const out = new Map<string,Record<string,unknown>>();
  let excludedCredits = 0;
  const fields = [["b0_30","0-30"],["b31_60","31-60"],["b61_90","61-90"],["b91_120","91-120"],["b120","120+"]];
  for (const [i,r] of rows.entries()) {
    const account=get(r,"patient_account"),asOf=parseDate(get(r,"as_of"));
    if (!account || isTotalLabel(account) || isExampleRow(r)) continue;
    const balances=fields.map(([f])=>parseMoney(get(r,f??"")));
    if (!asOf || balances.some(b=>b===null || !Number.isFinite(b))) {errors.push({row:first+i+1,reason:"Invalid patient aging date or balance"});continue;}
    const hash=await hashSupplementalIdentity(orgId,account,"patient");
    fields.forEach(([,bucket],j)=>{
      const balance = balances[j];
      if (balance === null || balance === undefined) return;
      if (balance < 0) { excludedCredits++; return; }
      const key=`${asOf}|${hash}|${bucket}`;
      out.set(key,{org_id:orgId,source_file_id:fileId,as_of:asOf,patient_hash:hash,bucket,balance:round2(Number(out.get(key)?.balance??0)+balance)});
    });
  }
  await inChunks([...out.values()],async data=>{must(await db.from("patient_ar_snapshots").upsert(data,{onConflict:"org_id,source_file_id,as_of,patient_hash,bucket"}),"save patient aging");});
  return { rows: out.size, excludedCredits };
}

async function writeFeeSchedule(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  rows: string[][],
  map: Mapping,
  errors: RowError[],
  firstDataRow: number,
) {
  const get = (r: string[], f: string) => (map[f] !== undefined ? (r[map[f]] ?? "").trim() : "");
  const payerId = await payerResolver(db, orgId);
  const out = [];
  const payerIds = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.every((c) => !String(c).trim())) continue;
    const rate = parseMoney(get(r, "rate"));
    const cpt = get(r, "cpt").toUpperCase();
    if (!/^[A-Z0-9]{5}$/.test(cpt) || rate === null || Number.isNaN(rate)) {
      errors.push({ row: firstDataRow + i + 1, reason: "Invalid CPT or rate" });
      continue;
    }
    const pId = await payerId(get(r, "payer"), {
      payerIdEdi: normalizePayerId(get(r, "payer_id")),
      financialClass: normalizeFinancialClass(get(r, "financial_class")).financialClass,
    });
    if (pId) payerIds.add(pId);
    out.push({
      org_id: orgId,
      payer_id: pId,
      cpt,
      modifier: get(r, "modifier").toUpperCase() || null,
      rate,
      source_file_id: fileId,
    });
  }
  for (const p of payerIds)
    must(
      await db.from("fee_schedules").delete().eq("org_id", orgId).eq("payer_id", p),
      "clear fee schedule",
    );
  await inChunks(out, async (c) => {
    must(await db.from("fee_schedules").insert(c), "insert fee_schedules");
  });
  return out.length;
}

async function writeStaffRoster(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  rows: string[][],
  map: Mapping,
  errors: RowError[],
  firstDataRow: number,
) {
  const get = (r: string[], f: string) => (map[f] !== undefined ? (r[map[f]] ?? "").trim() : "");
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.every((c) => !String(c).trim())) continue;
    const full = get(r, "full_name").trim();
    const parts = full.includes(",")
      ? full
          .split(",")
          .map((s) => s.trim())
          .reverse()
      : full.split(/\s+/);
    const first = get(r, "first_name") || (parts.length > 1 ? parts[0] : ""),
      last = get(r, "last_name") || (parts.length > 1 ? parts.slice(1).join(" ") : "");
    if (!first || !last) {
      errors.push({ row: firstDataRow + i + 1, reason: "First and last name are required" });
      continue;
    }
    const npi = get(r, "npi");
    if (npi && !/^\d{10}$/.test(npi))
      errors.push({
        row: firstDataRow + i + 1,
        reason: "NPI should be 10 digits (kept without NPI)",
      });
    out.push({
      org_id: orgId,
      source_file_id: fileId,
      first_name: first,
      last_name: last,
      role: get(r, "role") || null,
      npi: /^\d{10}$/.test(npi) ? npi : null,
      dob_enc: await encryptPhi(parseDate(get(r, "dob")) ?? undefined),
      phi_key_id: currentKeyId(),
    });
  }
  must(
    await db.from("staff_roster").delete().eq("org_id", orgId).eq("source_file_id", fileId),
    "clear roster",
  );
  await inChunks(out, async (c) => {
    must(await db.from("staff_roster").insert(c), "insert staff_roster");
  });
  return out.length;
}

async function writeCptFrequency(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  rows: string[][],
  map: Mapping,
  errors: RowError[],
  firstDataRow: number,
) {
  const get = (r: string[], f: string) => (map[f] !== undefined ? (r[map[f]] ?? "").trim() : "");
  const providers = await providerResolver(db, orgId);
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.every((c) => !String(c).trim())) continue;
    const cpt = get(r, "cpt").toUpperCase(),
      n = parseInt(get(r, "count").replace(/,/g, ""), 10);
    if (!/^[A-Z0-9]{5}$/.test(cpt) || !Number.isFinite(n)) {
      errors.push({ row: firstDataRow + i + 1, reason: "Invalid CPT or count" });
      continue;
    }
    out.push({
      org_id: orgId,
      source_file_id: fileId,
      provider_id: providers.find(get(r, "provider_npi"), get(r, "provider_name")),
      provider_name: get(r, "provider_name") || null,
      cpt,
      line_count: n,
      period_start: parseDate(get(r, "period_start")),
      period_end: parseDate(get(r, "period_end")),
    });
  }
  must(await db.from("cpt_frequency").delete().eq("source_file_id", fileId), "clear cpt frequency");
  await inChunks(out, async (c) => {
    must(await db.from("cpt_frequency").insert(c), "insert cpt_frequency");
  });
  return { count: out.length, unmatched: providers.unmatched() };
}

// ---------------------------------------------------------------------
// 7. Orchestration for one file
// ---------------------------------------------------------------------
const PREVIEW_ROWS = 5;
export function agingBucket(bucket: string, days: string): string | null {
  const normalized = bucket.trim().replace(/\s+/g, "").replace(/days$/i, "");
  if (["0-30", "31-60", "61-90", "91-120"].includes(normalized)) return normalized;
  if (/^(120\+|121\+|>120|over120)$/i.test(normalized)) return "120+";
  if (!/^\d+$/.test(days.trim())) return null;
  const age = Number(days);
  return age <= 30
    ? "0-30"
    : age <= 60
      ? "31-60"
      : age <= 90
        ? "61-90"
        : age <= 120
          ? "91-120"
          : "120+";
}
const templateSummary = () =>
  Object.fromEntries(
    Object.entries(TEMPLATES).map(([k, t]) => [
      k,
      { label: t.label, required: t.required, fields: Object.keys(t.fields) },
    ]),
  );

export async function processFile(
  db: SupabaseClient,
  fileId: string,
  backgroundJob = false,
): Promise<{ status: string; rows?: number; type?: string }> {
  const file = must(
    await db.from("files").select("*").eq("id", fileId).single(),
    "load file",
  ) as FileRow;
  if (!activeUpload(file)) throw new Error("FILE_ARCHIVED");
  const setStatus = async (status: string, extra: Record<string, unknown> = {}) =>
    must(
      await db
        .from("files")
        .update({ status, ...extra })
        .eq("id", fileId),
      "update file status",
    );
  const notUsed = async (detectedType: string) => {
    await setStatus("needs_mapping", { detected_type: detectedType, row_count: 0, error: { code: SUPPLEMENTAL_DISABLED_CODE, message: SUPPLEMENTAL_DISABLED_MESSAGE } });
    return { status: "needs_mapping", rows: 0, type: detectedType };
  };
  await setStatus("quarantined", { error: null, validation_status: "quarantined" });
  if (file.intake_purpose === "pre_submission") {
    const { processScrubFile } = await import("./claim-scrubber.server");
    return processScrubFile(db, fileId);
  }

  const dl = await db.storage.from("uploads").download(file.storage_path);
  if (dl.error || !dl.data) throw new Error("Could not read the uploaded file");
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const name = file.original_name ?? "";
  const bound = must(
    await db.rpc("bind_upload_content", {
      p_file: fileId,
      p_hash: await uploadContentHash(bytes.slice().buffer),
    }),
    "bind upload content",
  ) as string;
  if (bound !== fileId) {
    await setStatus("failed", { row_count: 0, error: { message: "This file is already uploaded" } });
    return { status: "skipped", rows: 0 };
  }
  let archive: ReturnType<typeof readUploadArchive> | null = null;
  let spreadsheetRows: string[][] | null = null;
  try {
    if (isZip(bytes) && !isXlsx(name, bytes)) {
      archive = readUploadArchive(bytes);
      // Validate every payload before storing any child; damaged nested ZIPs invalidate the parent too.
      for (const member of archive) {
        if (!member.read) continue;
        const payload = member.read();
        if (/\.zip$/i.test(member.name)) readUploadArchive(payload);
      }
    } else if (isXlsx(name, bytes)) spreadsheetRows = readSpreadsheet(bytes, name);
    else inspectUpload(bytes);
  } catch (e) {
    const zipText = isZip(bytes) && !isXlsx(name, bytes)
      ? (ZIP_ERROR_TEXT[(e as Error).message] ??
        'This ZIP could not be opened. Re-create it with your computer\'s standard "Compress" option.')
      : null;
    await setStatus("failed", {
      validation_status: "rejected",
      error: {
        message: zipText ?? (isXlsx(name, bytes)
          ? excelErrorMessage(e)
          : "File content was rejected. Upload an 837P, 835 or CSV export."),
      },
    });
    return { status: "failed" };
  }
  await setStatus("parsing", { validation_status: "validated" });

  if (
    /\.pdf$/i.test(name) ||
    (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)
  ) {
    await setStatus("failed", {
      error: { message: "This looks like a PDF of the report. Please export it as Excel or CSV." },
    });
    return { status: "failed" };
  }
  if (/\.xml$/i.test(name) || /^\s*<\?xml\b/i.test(decode(bytes.slice(0, 256)))) {
    await setStatus("failed", {
      error: {
        message: "This looks like an XML file. Please export it as Excel, CSV, or X12 (835/837P).",
      },
    });
    return { status: "failed" };
  }

  // ZIP of many files: each member passes the single-upload content check and becomes its own file (PRD 7)
  if (archive) {
    const ready = await db.rpc("upload_background_ready");
    if (ready.error && ready.error.code !== "PGRST202") throw new Error("UPLOAD_QUEUE_CHECK_FAILED");
    const background = ready.data === true;
    must(await db.from("files").update({ detected_type: "zip" }).eq("id", fileId), "record ZIP");
    const readable = archive.filter((m) => m.read && !m.status).length;
    if (
      !must(
        await db.rpc("upload_zip_members_allowed", { p_file: fileId, p_members: readable }),
        "check daily limit",
      )
    ) {
      await setStatus("failed", {
        error: {
          code: "DAILY_LIMIT",
          message: "Daily upload limit reached — try again tomorrow or contact support",
        },
      });
      return { status: "failed" };
    }
    let total = 0,
      added = 0;
    const summary: { name: string; status: string; rows?: number; file_id?: string }[] = [];
    const queued: Record<string, unknown>[] = [];
    const queuedHashes = new Set<string>();
    for (const member of archive) {
      const base = member.name.split("/").pop() || member.name;
      if (member.status?.startsWith("ignored:")) continue; // folders' hidden/system files are not reported
      let data: Uint8Array | null = null;
      let rejectReason: string | null = null;
      if (member.read && !member.status)
        try {
          data = member.read();
          if (isXlsx(base, data)) readSpreadsheet(data, base);
          else {
            if (isZip(data)) throw new Error("nested");
            inspectUpload(data);
          }
        } catch (e) {
          if (data && isXlsx(base, data)) rejectReason = `Skipped: ${excelErrorMessage(e)}`;
          data = null;
        }
      if (!data) {
        summary.push({
          name: base,
          status: member.status ?? rejectReason ?? "Skipped: not a supported report",
        });
        continue;
      }
      const hash = await uploadContentHash(data.slice().buffer);
      const same = must(
        await db
          .from("files")
          .select("*")
          .eq("org_id", file.org_id)
          .eq("content_sha256", hash)
          .in("status", ["uploaded", "quarantined", "parsing", "parsed", "needs_mapping"]),
        "check member content",
      ) as { id: string; status: string; deleted_at?: string | null }[];
      if (same.some(activeUpload) || queuedHashes.has(hash)) {
        summary.push({ name: base, status: "Skipped: Same file already uploaded" });
        continue;
      }
      const path = `${file.org_id}/${fileId}/${crypto.randomUUID()}-${base.replace(/[^\w.-]/g, "_")}`;
      const up = await db.storage.from("uploads").upload(path, data, { upsert: false });
      if (up.error) throw new Error(`store zip member: ${up.error.message}`);
      const childRow = {
        id: crypto.randomUUID(),
        batch_id: file.batch_id ?? null,
        org_id: file.org_id,
        uploaded_by: file.uploaded_by,
        storage_path: path,
        original_name: base,
        detected_type: x12Type(decode(data.slice(0, 4096))) ??
          detectSpreadsheetType(
            isXlsx(base, data) ? readSpreadsheet(data, base) : parseCsv(decode(data)),
          ),
        status: "uploaded",
        parent_file_id: fileId,
        size_bytes: data.length,
        content_sha256: hash,
      };
      if (background) {
        queued.push(childRow);
        queuedHashes.add(hash);
        added++;
        summary.push({ name: base, status: "queued", file_id: childRow.id });
        continue;
      }
      const child = must(
        await db
          .from("files")
          .insert(childRow)
          .select("id")
          .single(),
        "insert zip member",
      ) as { id: string };
      added++;
      // shortcut: retain inline parsing until the reviewed background queue migration is installed.
      const res = await processFile(db, child.id).catch(async () => {
        await db
          .from("files")
          .update({ status: "failed", error: { message: "We couldn't read this file." } })
          .eq("id", child.id);
        return { status: "failed", rows: 0 };
      });
      total += res.rows ?? 0;
      summary.push({ name: base, status: res.status, rows: res.rows });
    }
    if (queued.length) must(await db.from("files").insert(queued), "insert queued ZIP members");
    const skipped = summary.length - added;
    const message = `${added} file${added === 1 ? "" : "s"} added, ${skipped} skipped`;
    const status =
      added || summary.some((m) => m.status === "Skipped: Same file already uploaded")
        ? "parsed"
        : "failed";
    await setStatus(status, {
      row_count: total,
      detected_type: "zip",
      error: { message, added, skipped, members: summary },
    });
    return { status, rows: total };
  }

  // X12
  const head = decode(bytes.slice(0, 4096));
  const x12 = x12Type(head);
  let type = file.detected_type;
  const errors: RowError[] = [];
  let count: number | "waiting" = 0,
    unmatched: { npi: string; name: string; rows: number }[] = [];
  let excludedCredits = 0;
  let mismatch = false;
  const overlap = new Map<string, string>();
  const replacedByNewer = new Map<string, number>();
  const checkPractice = async (billing: string[], npis: string[], names: string[] = []) => {
    const org = must(
      await db.from("organizations").select("group_npi").eq("id", file.org_id).single(),
      "load practice NPI",
    ) as { group_npi: string | null };
    const providers = must(
      await db.from("providers").select("npi,full_name").eq("org_id", file.org_id),
      "load practice providers",
    ) as { npi: string | null; full_name: string }[];
    const knownNames = new Set(providers.map((p) => norm(p.full_name)));
    const knownLower = new Set(providers.map((p) => p.full_name.trim().toLowerCase()));
    const knownCanonical = new Set(providers.flatMap((p) => providerNameKeys(p.full_name)));
    mismatch =
      practiceMismatch(
        org.group_npi,
        providers.flatMap((p) => (p.npi ? [p.npi] : [])),
        billing,
        npis,
      ) ||
      (knownNames.size > 0 &&
        names.some(
          (n) =>
            n &&
            !isTotalLabel(n) &&
            !knownLower.has(n.trim().toLowerCase()) &&
            !knownNames.has(norm(n)) &&
            !providerNameKeys(n).some((k) => knownCanonical.has(k)),
        ));
  };

  if (x12) {
    const text = decode(bytes);
    type = x12;
    if (isSupplementalUpload(type) && !await supplementalUploadEnabled(db, file.org_id)) return notUsed(type);
    must(
      await db.from("files").update({ detected_type: type }).eq("id", fileId),
      "record X12 source",
    );
    const { segments } = tokenizeX12(text);
    await checkPractice(
      segments
        .filter(
          (s) =>
            (s[0] === "NM1" && s[1] === "85" && s[8] === "XX") ||
            (s[0] === "N1" && s[1] === "PE" && s[3] === "XX"),
        )
        .map((s) => (s[0] === "NM1" ? s[9] : s[4])),
      segments.filter((s) => s[0] === "NM1" && s[1] === "82" && s[8] === "XX").map((s) => s[9]),
    );
    if (x12 === "999" || x12 === "277CA") {
      const tokenized = tokenizeX12(text);
      count = await writeRejections(db,file.org_id,fileId,parseAcknowledgements(tokenized.segments,tokenized.component,x12));
    } else if (x12 === "835")
      count = await applyPayments(db, file.org_id, fileId, parse835(text), errors, overlap);
    else {
      await addProvidersFromClaims(db, file.org_id, segments);
      const r = await writeClaims(
        db,
        file.org_id,
        fileId,
        parse837P(text),
        errors,
        overlap,
        replacedByNewer,
      );
      count = r.count;
      unmatched = r.unmatched;
    }
  } else {
    if (type === "835" || type === "837P" || type === "999" || type === "277CA") {
      await setStatus("failed", {
        error: { message: `This file does not look like an X12 ${type} file (no ISA header).` },
      });
      return { status: "failed" };
    }
    let rows: string[][];
    let hadExampleRows = false;
    try {
      const rawRows = spreadsheetRows ?? parseCsv(decode(bytes));
      rows = rawRows.filter((r) => !isExampleRow(r));
      hadExampleRows = rawRows.length > rows.length;
    } catch {
      await setStatus("failed", {
        error: { message: "We couldn't open this file. Please export it as CSV or Excel." },
      });
      return { status: "failed" };
    }
    if (!rows.length) {
      await setStatus("failed", {
        row_count: 0,
        error: hadExampleRows
          ? { code: "TEMPLATE_EXAMPLE_ONLY", message: "No data rows - fill in the template first" }
          : { message: "The file is empty." },
      });
      return { status: "failed" };
    }

    if (isLeieReference(rows)) {
      await setStatus("failed", {
        error: {
          code: "REFERENCE_LIST_NOT_ALLOWED",
          message:
            "This is an OIG reference list, not a practice report. Reference lists belong in Admin reference data.",
        },
      });
      return { status: "failed" };
    }

    // Resolve report type before reusing a mapping; skip title/filter rows above the real header.
    if (!type) type = detectSpreadsheetType(rows);
    if (type && isSupplementalUpload(type) && !await supplementalUploadEnabled(db, file.org_id)) return notUsed(type);
    if (!type && isClaimLevelSummary(rows)) {
      await setStatus("failed", {
        error: {
          code: "CLAIM_LEVEL_SUMMARY",
          message: CLAIM_LEVEL_SUMMARY_MESSAGE,
        },
      });
      return { status: "failed" };
    }
    const detectedHeader = type ? mapColumns(rows, type) : null;
    if (isSupplementalUpload(type) && detectedHeader && detectedHeader.headerIndex >= 0) {
      const ignored = new Set(detectedHeader.headers.flatMap((h,i)=>isIgnoredPatientHeader(h)?[i]:[]));
      rows = rows.map((r,index)=>index <= detectedHeader.headerIndex ? r : r.map((cell,i)=>ignored.has(i)?"":cell));
    }
    const sigRow = (() => {
      if (detectedHeader && detectedHeader.headerIndex >= 0) return detectedHeader.headers;
      const top = rows.slice(0, 30);
      let bestRec: string[] | null = null;
      let bestRecCount = 1;
      let bestWide: string[] | null = null;
      let bestWideCount = 2;
      for (const r of top) {
        const rec = recognizedHeaders(r).length;
        if (rec > bestRecCount) {
          bestRecCount = rec;
          bestRec = r;
        }
        const nonEmpty = r.filter((c) => String(c).trim()).length;
        if (nonEmpty > bestWideCount) {
          bestWideCount = nonEmpty;
          bestWide = r;
        }
      }
      return bestRec ?? bestWide ?? [];
    })();
    const signature = headerSignature(sigRow);
    if (!type) {
      await setStatus("needs_mapping", {
        error: {
          message:
            "Not used in the audit. Confirm the report type and match its columns if this is an audit export.",
          recognized_headers: recognizedHeaders(sigRow),
          headers: sigRow,
          header_signature: signature,
          preview: rows.slice(rows.indexOf(sigRow) + 1, rows.indexOf(sigRow) + 1 + PREVIEW_ROWS),
          templates: templateSummary(),
        },
      });
      return { status: "needs_mapping" };
    }
    const pick = await loadSavedMapping(db, file.org_id, signature, type);
    const mapping = mapColumns(rows, type, pick?.mapping ?? null);
    const { headerIndex, map, headers } = mapping;
    const missing =
      type === "charge_detail" ||
      type === "charge_payment" ||
      (["payment_detail", "denial_report"].includes(type) && map.cpt !== undefined)
        ? mapping.missing.filter((f) => f !== "line_no")
        : mapping.missing;
    if (missing.length) {
      if (
        ["charge_detail", "payment_detail", "denial_report"].includes(type) &&
        map.cpt === undefined &&
        map.line_no === undefined &&
        isClaimLevelSummary(rows)
      ) {
        await setStatus("failed", {
          detected_type: null,
          error: {
            code: "CLAIM_LEVEL_SUMMARY",
            message: CLAIM_LEVEL_SUMMARY_MESSAGE,
          },
        });
        return { status: "failed" };
      }
      const hdr = headerIndex >= 0 ? headers : sigRow;
      const start = (headerIndex >= 0 ? headerIndex : rows.indexOf(sigRow)) + 1;
      await setStatus("needs_mapping", {
        detected_type: type,
        error: {
          message: "Some required columns were not recognized.",
          missing_fields: missing,
          headers: hdr,
          recognized_headers: recognizedHeaders(hdr),
          header_signature: headerSignature(hdr),
          preview: rows.slice(start, start + PREVIEW_ROWS),
          auto_map: Object.fromEntries(Object.entries(map).map(([f, i]) => [hdr[i], f])),
          templates: templateSummary(),
        },
      });
      return { status: "needs_mapping" };
    }
    const data = rows.slice(headerIndex + 1);
    if (hadExampleRows && data.every((r) => r.every((c) => !String(c ?? "").trim()))) {
      await setStatus("failed", {
        detected_type: type,
        row_count: 0,
        error: {
          code: "TEMPLATE_EXAMPLE_ONLY",
          message: "No data rows - fill in the template first",
        },
      });
      return { status: "failed", rows: 0 };
    }
    must(
      await db.from("files").update({ detected_type: type }).eq("id", fileId),
      "record CSV source",
    );
    const first = headerIndex + 1;
    const columnValues = (field: string) =>
      map[field] === undefined
        ? []
        : [...new Set(data.map((r) => (r[map[field]] ?? "").trim()).filter(Boolean))];
    await checkPractice(
      columnValues("billing_npi"),
      [...columnValues("rendering_npi"), ...columnValues("provider_npi"), ...columnValues("npi")],
      columnValues("provider_name"),
    );
    switch (type) {
      case "charge_detail": {
        const r = await writeClaims(
          db,
          file.org_id,
          fileId,
          chargeRowsToClaims(data, map, first, errors),
          errors,
          overlap,
          replacedByNewer,
        );
        count = r.count;
        unmatched = r.unmatched;
        break;
      }
      case "charge_payment": {
        const parsed = chargePaymentRowsToRecords(data, map, first, errors);
        const r = await writeClaims(
          db,
          file.org_id,
          fileId,
          parsed.claims,
          errors,
          overlap,
          replacedByNewer,
        );
        count = r.count;
        unmatched = r.unmatched;
        if (parsed.payments.length && r.count > 0) {
          await applyPayments(db, file.org_id, fileId, parsed.payments, errors, overlap);
        }
        break;
      }
      case "payment_detail":
        count = await applyPayments(
          db,
          file.org_id,
          fileId,
          paymentRowsToRecords(data, map, first, errors),
          errors,
          overlap,
        );
        break;
      case "denial_report":
        count = await writeDenialReport(db, file.org_id, fileId, data, map, errors, first);
        break;
      case "ar_aging":
        count = await writeArAging(db, file.org_id, fileId, data, map, errors, first);
        break;
      case "rejection_report":
        count = await writeRejections(db,file.org_id,fileId,rejectionRowsToRecords(data,map,first,errors));
        break;
      case "patient_ar": {
        const result = await writePatientAr(db,file.org_id,fileId,data,map,errors,first);
        count = result.rows;
        excludedCredits = result.excludedCredits;
        break;
      }
      case "fee_schedule":
        count = await writeFeeSchedule(db, file.org_id, fileId, data, map, errors, first);
        break;
      case "staff_roster":
        count = await writeStaffRoster(db, file.org_id, fileId, data, map, errors, first);
        break;
      case "cpt_frequency": {
        const r = await writeCptFrequency(db, file.org_id, fileId, data, map, errors, first);
        count = r.count;
        unmatched = r.unmatched;
        break;
      }
      default:
        await setStatus("failed", {
          error: { message: `Report type "${type}" is not supported.` },
        });
        return { status: "failed" };
    }
  }

  if (count === "waiting") {
    await setStatus("uploaded", {
      detected_type: type,
      error: {
        practice_mismatch: mismatch,
        message:
          "Waiting for the charge detail / 837P file. This file will be read automatically after it.",
      },
    });
    return { status: "waiting", type: type ?? undefined };
  }
  const replacedList = [...replacedByNewer]
    .map(([file, count]) => ({ file, count }))
    .sort((a, b) => a.file.localeCompare(b.file));
  await setStatus("parsed", {
    detected_type: type,
    row_count: count,
    error:
      errors.length || unmatched.length || mismatch || overlap.size || replacedList.length || excludedCredits
        ? {
            ...(excludedCredits ? { code: PATIENT_AR_CREDITS_CODE, excluded_credit_balances: excludedCredits } : {}),
            ...(overlap.size
              ? { source_overlap: [...overlap].map(([other, chosen]) => ({ other, chosen })) }
              : {}),
            ...(replacedList.length ? { replaced_by_newer: replacedList } : {}),
            practice_mismatch: mismatch,
            message: excludedCredits
              ? `${excludedCredits} credit balances excluded${errors.length ? `; ${errors.length} row(s) need attention (download the error list)` : ""}`
              : errors.length
              ? `${errors.length} row(s) need attention (download the error list)`
              : unmatched.length
                ? "Some providers were not recognized"
                : undefined,
            rows: errors.slice(0, 1000),
            error_count: errors.length,
            unmatched_providers: unmatched,
          }
        : null,
  });
  await db
    .from("audit_log")
    .insert({ org_id: file.org_id, action: "parse_file", entity: "files", entity_id: fileId });

  // claims (re)loaded -> re-link payment, 835 and denial files of this org (idempotent upserts)
  if (type === "charge_detail" || type === "charge_payment" || type === "837P") {
    if (backgroundJob) {
      // The statement trigger requeues payments only when the final pending charge finishes.
      return { status: "parsed", rows: count, type };
    }
    const others = must(
      await db
        .from("files")
        .select("id")
        .eq("org_id", file.org_id)
        .in("detected_type", ["payment_detail", "835", "denial_report"])
        .in("status", ["uploaded", "failed", "parsed"]),
      "find payment files",
    ) as { id: string }[];
    for (const w of others) await processFile(db, w.id).catch(() => console.error("RELINK_FAILED"));
  }
  return { status: "parsed", rows: count, type: type ?? undefined };
}

// ---------------------------------------------------------------------
// 8. HTTP handler
// ---------------------------------------------------------------------
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

/** Processes the practice's waiting files one at a time (oldest first) for up to ~40 s; another request already working returns "queued". */
export async function drainQueue(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  budgetMs = 40_000,
) {
  const end = Date.now() + budgetMs;
  let processed = 0;
  while (Date.now() < end) {
    const next = must(
      await db.rpc("claim_next_upload_file", { p_org: orgId }),
      "claim next file",
    ) as string | null;
    if (!next) break;
    await processFile(db, next).catch(async (e) => {
      const code = safeParseFailureCode(e);
      console.error("PARSE_FILE_FAILED");
      await db
        .from("files")
        .update({
          status: "failed",
          error: {
            ...(code ? { code } : {}),
            message: "We couldn't read this file. Please check the export and try again.",
          },
        })
        .eq("id", next);
    });
    processed++;
  }
  const { data } = await db.from("files").select("status").eq("id", fileId).single();
  return { status: data?.status === "uploaded" ? "queued" : (data?.status ?? "queued"), processed };
}

/** Polls the practice slot for up to ~40 s; true once this file holds it. */
export async function waitForSlot(
  db: SupabaseClient,
  orgId: string,
  fileId: string,
  budgetMs = 40_000,
  stepMs = 2_000,
) {
  const end = Date.now() + budgetMs;
  for (;;) {
    if (
      must(
        await db.rpc("claim_upload_slot", { p_org: orgId, p_file: fileId }),
        "claim upload slot",
      ) === true
    )
      return true;
    if (Date.now() + stepMs > end) return false;
    await new Promise((r) => setTimeout(r, stepMs));
  }
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const authHeader = req.headers.get("Authorization") ?? "";
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: u } = await userDb.auth.getUser(authHeader.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  let fileId: string;
  try {
    fileId = (await req.json()).file_id;
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  if (!fileId) return json({ error: "file_id is required" }, 400);
  const { data: visible } = await userDb
    .from("files")
    .select("id,org_id")
    .eq("id", fileId)
    .maybeSingle(); // RLS check
  if (!visible) return json({ error: "File not found" }, 404);
  const { data: myOrg } = await userDb.rpc("my_org_id");
  if (myOrg !== visible.org_id) return json({ error: "Not allowed" }, 403);

  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: target } = await db
    .from("files")
    .select("status,error,batch_id")
    .eq("id", fileId)
    .single();
  const ready = await db.rpc("upload_background_ready");
  if (ready.error && ready.error.code !== "PGRST202")
    return json({ error: "Could not check the upload queue. Please try again." }, 503);
  const backgroundReady = ready.data === true;
  if (backgroundReady && target?.batch_id &&
      ((target.status === "uploaded" && target.error == null) ||
        target.status === "parsing" || target.status === "quarantined")) {
    const wake = await db.rpc("upload_wake_worker");
    if (wake.error) return json({ error: "Could not start the upload queue. Please try again." }, 503);
    return json({ status: "queued" });
  }
  const retryable =
    target?.status === "failed" ||
    target?.status === "needs_mapping" ||
    (target?.status === "uploaded" && target.error != null) ||
    (target?.status === "parsed" &&
      Array.isArray((target.error as { unmatched_providers?: unknown[] } | null)?.unmatched_providers) &&
      ((target.error as { unmatched_providers?: unknown[] }).unmatched_providers?.length ?? 0) > 0);
  if (backgroundReady && retryable) {
    const reset = await db
      .from("files")
      .update({ status: "uploaded", error: null, processing_started_at: null })
      .eq("id", fileId)
      .eq("org_id", visible.org_id)
      .in("status", ["failed", "needs_mapping", "uploaded", "parsed"]);
    if (reset.error) return json({ error: "Could not retry this file. Please try again." }, 503);
    const wake = await db.rpc("upload_wake_worker");
    if (wake.error) return json({ error: "Could not start the upload queue. Please try again." }, 503);
    return json({ status: "queued" });
  }
  if (retryable) {
    const reset = await db
      .from("files")
      .update({ status: "uploaded", error: null, processing_started_at: null })
      .eq("id", fileId)
      .eq("org_id", visible.org_id)
      .in("status", ["failed", "needs_mapping", "uploaded", "parsed"]);
    if (reset.error) return json({ error: "Could not retry this file. Please try again." }, 503);
  }
  // Batch uploads go through the one-at-a-time practice queue.
  if (target?.batch_id && target.status === "uploaded" && target.error == null)
    return json(await drainQueue(db, visible.org_id, fileId));
  // Re-reads and mapping wait for the same practice slot, so only one file is read at a time.
  if (!(await waitForSlot(db, visible.org_id, fileId)))
    return json(
      { status: "busy", error: "Another file is being read — try again in a minute." },
      409,
    );
  try {
    const out = backgroundReady ? await processFile(db, fileId, true) : await processFile(db, fileId);
    if (backgroundReady) await db.rpc("upload_wake_worker");
    else await drainQueue(db, visible.org_id, fileId, 20_000).catch(() => null);
    return json(out);
  } catch (e) {
    const code = safeParseFailureCode(e);
    console.error("PARSE_FILE_FAILED");
    await db
      .from("files")
      .update({
        status: "failed",
        error: {
          ...(code ? { code } : {}),
          message: "We couldn't read this file. Please check the export and try again.",
        },
      })
      .eq("id", fileId);
    return json(
      { status: "failed", message: "File processing failed. Please check your export." },
      500,
    );
  }
}

if (!Deno.env.get("PARSE_FILE_TEST")) Deno.serve(handler);
