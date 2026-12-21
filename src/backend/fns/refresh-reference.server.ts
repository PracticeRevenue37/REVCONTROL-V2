// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: refresh-reference                     (PRD 14.4, 12.3 /admin/reference)
// Loads reference datasets, records version + row count, and keeps the previous
// version if a load fails (engines keep using it).
//
//   { dataset: "leie" }                         downloads the OIG LEIE file (monthly cron;
//                                               or pass a path to load an uploaded LEIE CSV)
//   { dataset, path, version? }                 loads a file an admin uploaded to the private
//                                               "reference" bucket (CSV, TXT/TSV or XLSX)
//   datasets: ncci_ptp, ncci_mue, mpfs, icd10, hcpcs, carc_rarc, em_benchmarks, lcd
//
// NCCI PTP is very large; rows are kept only when one of the two codes is in the
// launch-specialty ranges (dermatology procedures, pathology, E/M). Set
// REFERENCE_CPT_SCOPE="all" to keep everything (needs a paid plan for time limits).
// Callers: admin (MFA) or the service role (scheduled job).
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";
import { identifyIcd10Release } from "@/lib/icd10-releases";
import { stageIcd10Release } from "./icd10-reference.server";

const LEIE_URL = "https://oig.hhs.gov/exclusions/downloadables/UPDATED.csv";
const INSERT_CHUNK = 1000;

// ---------- file readers ----------
const LEIE_REASONS = ["QUOTE", "COLUMNS", "NAME", "NPI", "REQUIRED", "DATE"] as const;
type LeieReason = (typeof LEIE_REASONS)[number];
class LeieRowError extends Error {
  constructor(
    readonly row: number,
    readonly field: number,
    readonly reason: LeieReason,
    readonly counts?: { sourceRows: number; personRows: number; businessRows: number },
  ) {
    super("LEIE_ROW_INVALID");
  }
}
function parseDelimited(text: string, delim: string, strict = false): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    q = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          q = false;
          closed = true;
        }
      } else field += ch;
    } else if (ch === '"') {
      if (strict && (field !== "" || closed))
        throw new LeieRowError(rows.length + 1, row.length + 1, "QUOTE");
      q = true;
    } else if (ch === delim) {
      row.push(field);
      field = "";
      closed = false;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      closed = false;
    } else {
      if (strict && closed) throw new LeieRowError(rows.length + 1, row.length + 1, "QUOTE");
      field += ch;
    }
  }
  if (strict && q) throw new LeieRowError(rows.length + 1, row.length + 1, "QUOTE");
  if (field !== "" || row.length || closed) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
function readRows(name: string, bytes: Uint8Array): string[][] {
  if (/\.xlsx?$/i.test(name)) {
    const wb = XLSX.read(bytes, { type: "array", cellDates: true });
    return (
      XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {
        header: 1,
        raw: false,
        dateNF: "yyyymmdd",
        defval: "",
      }) as unknown[][]
    ).map((r) => r.map((c) => String(c ?? "")));
  }
  const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/, 5).join("\n");
  return parseDelimited(
    text,
    first.includes("\t") ? "\t" : first.includes("|") && !first.includes(",") ? "|" : ",",
  );
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
/** Find a header row containing every required alias group; return column index per field. */
function locate(rows: string[][], fields: Record<string, string[]>, required: string[]) {
  for (let i = 0; i < Math.min(rows.length, 50); i++) {
    const h = rows[i].map(norm),
      map: Record<string, number> = {};
    for (const [f, names] of Object.entries(fields)) {
      const idx = h.findIndex((c) => names.some((n) => c === n || c.startsWith(n)));
      if (idx >= 0) map[f] = idx;
    }
    if (required.every((f) => map[f] !== undefined)) return { start: i + 1, map };
  }
  throw new Error(`Header row not found (need: ${required.join(", ")})`);
}
const ymd = (v?: string) => {
  const s = (v ?? "").trim();
  if (/^\d{8}$/.test(s) && s !== "00000000")
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
export const isReferenceCptInScope = (code: string) => {
  if ((Deno.env.get("REFERENCE_CPT_SCOPE") ?? "specialty") === "all") return true;
  return /^(1[0-7]\d{3}|69\d{3}|88[0-3]\d{2}|92[56]\d{2}|96[34]\d{2}|992\d{2}|993\d{2}|994\d{2}|G\d{4}|J\d{4}|V5\d{3})$/.test(
    code,
  );
};
const inScope = isReferenceCptInScope;

// ---------- dataset definitions ----------
type Def = {
  table: string;
  fields: Record<string, string[]>;
  required: string[];
  row: (get: (f: string) => string) => Record<string, unknown> | null;
  conflict?: string;
};
const DEFS: Record<string, Def> = {
  ncci_ptp: {
    table: "ref_ncci_ptp",
    required: ["col1", "col2", "effective"],
    fields: {
      col1: ["column 1", "column1", "col1"],
      col2: ["column 2", "column2", "col2"],
      effective: ["effective date", "effective"],
      deletion: ["deletion date", "deletion"],
      modifier: ["modifier", "modifier indicator"],
      rationale: ["ptp edit rationale", "rationale"],
    },
    row: (g) => {
      const c1 = g("col1").trim().toUpperCase(),
        c2 = g("col2").trim().toUpperCase();
      if (!/^[0-9A-Z]{5}$/.test(c1) || !/^[0-9A-Z]{5}$/.test(c2) || !(inScope(c1) || inScope(c2)))
        return null;
      return {
        col1: c1,
        col2: c2,
        effective: ymd(g("effective")) ?? "1996-01-01",
        deletion: g("deletion").trim() === "*" ? null : ymd(g("deletion")),
        modifier_indicator: parseInt(g("modifier"), 10) || 0,
        rationale: g("rationale") || null,
      };
    },
  },
  ncci_mue: {
    table: "ref_ncci_mue",
    required: ["cpt", "mue"],
    fields: {
      cpt: ["hcpcs cpt code", "hcpcs", "cpt"],
      mue: ["practitioner services mue values", "mue values", "mue value", "mue"],
      mai: ["mue adjudication indicator", "mai"],
      rationale: ["mue rationale", "rationale"],
    },
    row: (g) => {
      const cpt = g("cpt").trim().toUpperCase(),
        v = parseInt(g("mue"), 10);
      if (!/^[0-9A-Z]{5}$/.test(cpt) || !Number.isFinite(v)) return null;
      return {
        cpt,
        mue_value: v,
        mai: parseInt(g("mai"), 10) || null,
        rationale: g("rationale") || null,
      };
    },
  },
  mpfs: {
    table: "ref_mpfs",
    required: ["cpt", "nonfacility_rate"],
    fields: {
      year: ["year"],
      locality: ["locality"],
      cpt: ["cpt", "hcpcs"],
      modifier: ["modifier", "mod"],
      nonfacility_rate: ["nonfacility rate", "non facility rate", "nonfacility"],
      facility_rate: ["facility rate", "facility"],
      global_days: ["global days", "glob days", "global"],
      mpi: ["mult proc indicator", "mult proc", "multiple procedure"],
    },
    row: (g) => {
      const cpt = g("cpt").trim().toUpperCase(),
        nf = parseFloat(g("nonfacility_rate").replace(/[$,]/g, ""));
      if (!/^[0-9A-Z]{5}$/.test(cpt) || !Number.isFinite(nf)) return null;
      const f = parseFloat(g("facility_rate").replace(/[$,]/g, ""));
      return {
        year: parseInt(g("year"), 10) || new Date().getFullYear(),
        locality: g("locality") || "NATIONAL",
        cpt,
        modifier: g("modifier").trim().toUpperCase() || null,
        nonfacility_rate: nf,
        facility_rate: Number.isFinite(f) ? f : nf,
        global_days: g("global_days").trim() || null,
        mult_proc_indicator: g("mpi").trim() || null,
      };
    },
  },
  hcpcs: {
    table: "ref_hcpcs",
    required: ["code"],
    conflict: "code",
    fields: {
      code: ["hcpc", "hcpcs", "code"],
      status: ["status", "action cd"],
      effective: ["add dt", "effective"],
      deletion: ["term dt", "deletion"],
    },
    row: (g) => {
      const c = g("code").trim().toUpperCase();
      return /^[A-Z0-9]{5}$/.test(c)
        ? {
            code: c,
            status: g("status") || null,
            effective: ymd(g("effective")),
            deletion: ymd(g("deletion")),
          }
        : null;
    },
  },
  clfs: {
    table: "ref_clfs",
    required: ["code"],
    conflict: "year,code,modifier",
    fields: {
      year: ["year"],
      code: ["hcpcs", "cpt", "code"],
      modifier: ["mod", "modifier"],
      effective: ["eff date", "effective date", "effective"],
      indicator: ["indicator"],
      rate: ["rate", "payment limit", "fee"],
      short_desc: ["shortdesc", "short desc", "description"],
    },
    row: (g) => {
      const c = g("code").trim().toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(c)) return null;
      const rateNum = parseFloat(g("rate").replace(/[$,]/g, ""));
      return {
        year: parseInt(g("year"), 10) || new Date().getFullYear(),
        code: c,
        modifier: g("modifier").trim().toUpperCase(),
        effective: ymd(g("effective")),
        indicator: g("indicator").trim() || null,
        rate: Number.isFinite(rateNum) ? rateNum : null,
        short_desc: g("short_desc").trim().slice(0, 160) || null,
      };
    },
  },
  vaccines: {
    table: "ref_vaccines",
    required: ["code"],
    conflict: "code",
    fields: {
      code: ["code", "cpt", "hcpcs", "cpt code"],
      short_desc: ["short desc", "shortdesc", "short description", "description", "vaccine"],
      cvx_code: ["cvx", "cvx code"],
      source: ["source"],
      effective: ["effective", "eff date", "effective date"],
    },
    row: (g) => {
      const c = g("code").trim().toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(c)) return null;
      return {
        code: c,
        short_desc: g("short_desc").trim().slice(0, 160) || null,
        cvx_code: g("cvx_code").trim() || null,
        source: g("source").trim() || null,
        effective: ymd(g("effective")),
      };
    },
  },
  carc_rarc: {
    table: "ref_carc_rarc",
    required: ["code", "code_type"],
    fields: {
      code: ["code"],
      code_type: ["code type", "type"],
      description: ["description"],
      category: ["category"],
      preventable: ["preventable"],
    },
    row: (g) => {
      const t = g("code_type").trim().toUpperCase();
      return g("code") && (t === "CARC" || t === "RARC")
        ? {
            code: g("code").trim().toUpperCase(),
            code_type: t,
            description: g("description") || null,
            category: g("category") || null,
            preventable: /^(y|yes|true|1)$/i.test(g("preventable").trim()),
          }
        : null;
    },
  },
  em_benchmarks: {
    table: "ref_em_benchmarks",
    required: ["specialty", "cpt", "share"],
    fields: {
      year: ["year"],
      specialty: ["specialty"],
      cpt: ["cpt", "hcpcs"],
      share: ["share pct", "share", "percent"],
    },
    row: (g) => {
      const s = parseFloat(g("share"));
      return Number.isFinite(s)
        ? {
            year: parseInt(g("year"), 10) || new Date().getFullYear(),
            specialty: g("specialty").trim().toLowerCase(),
            cpt: g("cpt").trim(),
            share_pct: s,
          }
        : null;
    },
  },
  lcd: {
    table: "ref_lcd_codes",
    required: ["lcd_id", "cpt", "icd10"],
    fields: {
      lcd_id: ["lcd id", "lcd"],
      cpt: ["cpt", "hcpcs"],
      icd10: ["icd10", "icd 10", "icd"],
      covered: ["covered"],
      effective: ["effective"],
    },
    row: (g) =>
      g("cpt") && g("icd10")
        ? {
            lcd_id: g("lcd_id"),
            cpt: g("cpt").trim().toUpperCase(),
            icd10: g("icd10").replace(/\./g, "").trim().toUpperCase(),
            covered: !/^(n|no|false|0)$/i.test(g("covered").trim()),
            effective: ymd(g("effective")),
          }
        : null,
  },
};

export const LEIE_COLUMNS = [
  "LASTNAME",
  "FIRSTNAME",
  "MIDNAME",
  "BUSNAME",
  "GENERAL",
  "SPECIALTY",
  "UPIN",
  "NPI",
  "DOB",
  "ADDRESS",
  "CITY",
  "STATE",
  "ZIP",
  "EXCLTYPE",
  "EXCLDATE",
  "REINDATE",
  "WAIVERDATE",
  "WVRSTATE",
];

export function leieRows(text: string) {
  const rows = parseDelimited(text.replace(/^\uFEFF/, ""), ",", true);
  const h = rows[0];
  if (!h || h.length !== LEIE_COLUMNS.length || h.some((c, i) => c !== LEIE_COLUMNS[i]))
    throw new Error("LEIE_HEADER_INVALID");
  const at = (r: string[], k: string) => (r[h.indexOf(k)] ?? "").trim();
  let businessRows = 0;
  const people = [];
  for (const [index, r] of rows.slice(1).entries()) {
    const fail = (field: number, reason: LeieReason): never => {
      throw new LeieRowError(index + 2, field, reason, {
        sourceRows: rows.length - 1,
        personRows: people.length,
        businessRows,
      });
    };
    const date = (key: string) => {
      const value = at(r, key),
        field = h.indexOf(key) + 1;
      if (!value || value === "00000000" || (key !== "EXCLDATE" && value === "0")) return null;
      if (!/^\d{8}$/.test(value)) return fail(field, "DATE");
      const result = ymd(value);
      if (!result) return fail(field, "DATE");
      const parsed = new Date(`${result}T00:00:00Z`);
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result)
        return fail(field, "DATE");
      return result;
    };
    if (r.length !== h.length) fail(0, "COLUMNS");
    if (!at(r, "LASTNAME") && !at(r, "BUSNAME")) fail(1, "NAME");
    const npi = at(r, "NPI");
    if (npi && npi !== "0" && !/^\d{10}$/.test(npi)) fail(8, "NPI");
    if (!at(r, "EXCLTYPE")) fail(14, "REQUIRED");
    const dob = date("DOB");
    const exclDate = date("EXCLDATE");
    const reinstateDate = date("REINDATE");
    date("WAIVERDATE");
    if (!exclDate) fail(15, "REQUIRED");
    if (!at(r, "LASTNAME")) {
      businessRows++;
      continue;
    }
    people.push({
      last_name: at(r, "LASTNAME"),
      first_name: at(r, "FIRSTNAME"),
      mid_name: at(r, "MIDNAME") || null,
      npi: /^0+$/.test(at(r, "NPI")) ? null : at(r, "NPI") || null,
      dob,
      excl_type: at(r, "EXCLTYPE") || null,
      excl_date: exclDate,
      reinstate_date: reinstateDate,
      state: at(r, "STATE") || null,
    });
  }
  return { rows: people, businessRows, sourceRows: rows.length - 1 };
}

// ---------- load with version swap ----------
async function load(
  db: SupabaseClient,
  dataset: string,
  table: string,
  rows: Record<string, unknown>[],
  version: string,
  conflict?: string,
) {
  if (!rows.length) throw new Error("No valid rows found in the file");
  const withVer = rows.map((r) => ({ ...r, version }));
  for (let i = 0; i < withVer.length; i += INSERT_CHUNK) {
    const chunk = withVer.slice(i, i + INSERT_CHUNK);
    const res = conflict
      ? await db.from(table).upsert(chunk, { onConflict: conflict })
      : await db.from(table).insert(chunk);
    if (res.error) {
      if (!conflict) await db.from(table).delete().eq("version", version); // roll back the partial new version
      throw new Error(res.error.message);
    }
  }
  if (!conflict) {
    const del = await db.from(table).delete().neq("version", version); // previous version is replaced only after success
    if (del.error) throw new Error(del.error.message);
  }
  await db.from("ref_datasets").upsert(
    {
      dataset,
      version,
      row_count: rows.length,
      loaded_at: new Date().toISOString(),
      status: "ok",
      error: null,
    },
    { onConflict: "dataset" },
  );
  return { dataset, version, rows: rows.length };
}

export async function refresh(
  db: SupabaseClient,
  dataset: string,
  path: string | null,
  versionIn: string | null,
  effective: string | null,
) {
  if (dataset === "leie") return leieStart(db, path, versionIn);
  if (dataset === "icd10") {
    if (!path) throw new Error("ICD10_UPLOAD_REQUIRED");
    const release = identifyIcd10Release(path, versionIn);
    const dl = await db.storage.from("reference").download(path);
    if (dl.error || !dl.data) throw new Error("ICD10_DOWNLOAD_FAILED");
    return stageIcd10Release(db, release, new Uint8Array(await dl.data.arrayBuffer()));
  }
  await db
    .from("ref_datasets")
    .upsert({ dataset, status: "running", error: null }, { onConflict: "dataset" });
  try {
    const today = new Date().toISOString().slice(0, 10);
    if (!path) throw new Error("Upload the file to the reference bucket first");
    const dl = await db.storage.from("reference").download(path);
    if (dl.error || !dl.data) throw new Error("Could not read the uploaded reference file");
    const bytes = new Uint8Array(await dl.data.arrayBuffer());
    const name = path.split("/").pop() ?? path;
    const version = versionIn ?? `${name} (${today})`;
    const def = DEFS[dataset];
    if (!def) throw new Error(`Unknown dataset ${dataset}`);
    const out = parseReferenceDatasetRows(dataset, name, bytes);
    return await load(db, dataset, def.table, out, version, def.conflict);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db
      .from("ref_datasets")
      .upsert({ dataset, status: "failed", error: msg }, { onConflict: "dataset" });
    throw e;
  }
}

/** Parse an uploaded reference dataset file into canonical table rows without DB I/O. */
export function parseReferenceDatasetRows(
  dataset: string,
  name: string,
  bytes: Uint8Array,
): Record<string, unknown>[] {
  const def = DEFS[dataset];
  if (!def) throw new Error(`Unknown dataset ${dataset}`);
  const rows = readRows(name, bytes);
  const { start, map } = locate(rows, def.fields, def.required);
  const out: Record<string, unknown>[] = [];
  for (const r of rows.slice(start)) {
    const v = def.row((f) => (map[f] !== undefined ? String(r[map[f]] ?? "") : ""));
    if (v) out.push(v);
  }
  return out;
}

// ---------- staged LEIE reload (each step fits in one short request) ----------
// start: download + parse, stage rows as part files, record pending progress on ref_datasets.
// advance (called every minute by the worker cron): copy one part into ref_leie_staging,
// or, when all are staged, leie_activate swaps the active list in one transaction (deduped).
// The active list is never touched until the staged copy is complete. A reload stuck for
// over 2 hours is failed and cleaned up.
export const LEIE_CHUNK_ROWS = 15000;
const LEIE_STUCK_MS = 2 * 3600 * 1000;
type LeieDiagnostics = {
  stage: "download" | "body" | "parse" | "staging" | "progress" | "activation";
  reload_id: string;
  http_status?: number | null;
  content_type?: string | null;
  bytes?: number | null;
  row_count?: number | null;
  processed_rows?: number | null;
  activated_rows?: number | null;
  business_rows?: number | null;
  source_rows?: number | null;
};

/** Explicit allowlist: never spread upstream data or log an exception/body/path. */
export function logLeieDiagnostics(d: LeieDiagnostics, error?: unknown) {
  const count = (n: number | null | undefined) =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
  const mime = d.content_type?.split(";", 1)[0].trim().toLowerCase();
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  console.log(
    JSON.stringify({
      kind: "leie_diagnostic",
      ts: new Date().toISOString(),
      stage: d.stage,
      reload_id: /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(d.reload_id)
        ? d.reload_id
        : null,
      http_status:
        d.http_status &&
        Number.isInteger(d.http_status) &&
        d.http_status >= 100 &&
        d.http_status <= 599
          ? d.http_status
          : null,
      content_type:
        mime &&
        [
          "text/csv",
          "text/plain",
          "text/html",
          "application/csv",
          "application/octet-stream",
          "application/json",
        ].includes(mime)
          ? mime
          : null,
      bytes: count(d.bytes),
      row_count: count(d.row_count),
      processed_rows: count(d.processed_rows),
      activated_rows: count(d.activated_rows),
      business_rows: count(d.business_rows),
      source_rows: count(d.source_rows),
      invalid_row: error instanceof LeieRowError ? count(error.row) : null,
      invalid_field:
        error instanceof LeieRowError
          ? error.field === 0
            ? "COLUMN_COUNT"
            : (LEIE_COLUMNS[error.field - 1] ?? "COLUMN_COUNT")
          : null,
      invalid_reason: error instanceof LeieRowError ? error.reason : null,
      error_code: error === undefined ? null : leieFailureCode(error),
    }),
  );
}

/** The database's own activation refusal as a fixed code; never its text (LEIE_INCOMPLETE carries counts). */
export function leieActivateReason(message: unknown) {
  const reason = /^LEIE_(COUNT_OUT_OF_RANGE|INCOMPLETE|ROW_INVALID)\b/.exec(String(message ?? ""));
  return reason ? `LEIE_${reason[1]}` : "LEIE_ACTIVATE_FAILED";
}

export function leieFailureCode(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  return [
    "LEIE_DOWNLOAD_FAILED",
    "LEIE_BODY_FAILED",
    "LEIE_PARSE_FAILED",
    "LEIE_HEADER_INVALID",
    "LEIE_ROW_INVALID",
    "LEIE_FILE_INCOMPLETE",
    "LEIE_STAGE_FAILED",
    "LEIE_PROGRESS_FAILED",
    "LEIE_RELOAD_TIMEOUT",
    "LEIE_ACTIVATE_FAILED",
    "LEIE_COUNT_OUT_OF_RANGE",
    "LEIE_INCOMPLETE",
    "LEIE_LIST_TOO_SMALL",
    "LEIE_PART_MISSING",
    "LEIE_PART_INVALID",
  ].includes(code)
    ? code
    : "LEIE_RELOAD_FAILED";
}

export function leieFailureRecord(code: string, error: unknown, status?: number | null) {
  const safeCode = leieFailureCode(new Error(code));
  // Preserve control-flow codes exactly; these describe application failures, not HTTP responses.
  if (
    ["LEIE_LIST_TOO_SMALL", "LEIE_RELOAD_TIMEOUT", "LEIE_COUNT_OUT_OF_RANGE", "LEIE_INCOMPLETE"].includes(
      safeCode,
    )
  )
    return safeCode;
  const type =
    error instanceof Error &&
    ["TypeError", "TimeoutError", "AbortError", "SyntaxError"].includes(error.name)
      ? error.name.replace(/Error$/, "").toUpperCase()
      : "ERROR";
  const http =
    typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599
      ? String(status)
      : "NA";
  const detail =
    error instanceof LeieRowError &&
    Number.isSafeInteger(error.row) &&
    error.row > 0 &&
    error.row <= 999999999 &&
    Number.isInteger(error.field) &&
    error.field >= 0 &&
    error.field <= 18 &&
    LEIE_REASONS.includes(error.reason)
      ? `_R${error.row}_F${error.field}_${error.reason}`
      : "";
  return `${safeCode}_${type}_HTTP_${http}${detail}`;
}
const stagePart = (version: string, part: number) =>
  `_staging/leie-${version.replace(/[^A-Za-z0-9-]/g, "_")}-${part}.json`;

async function leieCleanup(db: SupabaseClient, version: string | null, total: number | null) {
  if (version && total)
    await db
      .from("ref_leie_staging")
      .delete()
      .in(
        "version",
        Array.from(
          { length: Math.ceil(total / LEIE_CHUNK_ROWS) },
          (_, i) => `${version}#${i * LEIE_CHUNK_ROWS}`,
        ),
      );
  if (version && total)
    await db.storage
      .from("reference")
      .remove(
        Array.from({ length: Math.ceil(total / LEIE_CHUNK_ROWS) }, (_, i) => stagePart(version, i)),
      );
}

export async function leieFail(
  db: SupabaseClient,
  version: string | null,
  total: number | null,
  e: unknown,
): Promise<never> {
  await leieCleanup(db, version, total);
  throw e;
}

export async function leieStart(
  db: SupabaseClient,
  path: string | null = null,
  versionIn: string | null = null,
) {
  const reserved = await db.rpc("ref_reload_begin", { p_dataset: "leie" });
  if (reserved.error) throw new Error("LEIE_START_FAILED");
  if (!reserved.data) return { status: "running" };
  const id = reserved.data as string;
  const version = `${versionIn ?? "LEIE"} ${new Date().toISOString()} ${id}`;
  let total: number | null = null;
  let stage = "LEIE_DOWNLOAD_FAILED";
  const diagnostics: LeieDiagnostics = { stage: "download", reload_id: id };
  logLeieDiagnostics(diagnostics);
  try {
    let text: string;
    if (path) {
      const dl = await db.storage.from("reference").download(path);
      if (dl.error || !dl.data) throw new Error("LEIE_DOWNLOAD_FAILED");
      diagnostics.content_type = dl.data.type;
      diagnostics.stage = "body";
      logLeieDiagnostics(diagnostics);
      stage = "LEIE_BODY_FAILED";
      const bytes = new Uint8Array(await dl.data.arrayBuffer());
      diagnostics.bytes = bytes.byteLength;
      text = new TextDecoder().decode(bytes);
    } else {
      const res = await fetch(LEIE_URL, {
        signal: AbortSignal.timeout(45000),
        headers: {
          "User-Agent": "Mozilla/5.0",
          Accept: "text/csv,text/plain,*/*",
        },
      });
      diagnostics.http_status = res.status;
      diagnostics.content_type = res.headers.get("content-type");
      logLeieDiagnostics(diagnostics);
      if (!res.ok) throw new Error("LEIE_DOWNLOAD_FAILED");
      stage = "LEIE_BODY_FAILED";
      diagnostics.stage = "body";
      logLeieDiagnostics(diagnostics);
      const bytes = new Uint8Array(await res.arrayBuffer());
      diagnostics.bytes = bytes.byteLength;
      text = new TextDecoder().decode(bytes);
    }
    stage = "LEIE_PARSE_FAILED";
    diagnostics.stage = "parse";
    logLeieDiagnostics(diagnostics);
    const parsed = leieRows(text);
    const rows = parsed.rows;
    diagnostics.business_rows = parsed.businessRows;
    diagnostics.source_rows = parsed.sourceRows;
    diagnostics.row_count = rows.length;
    logLeieDiagnostics(diagnostics);
    if (rows.length < 1000) throw new Error("LEIE_FILE_INCOMPLETE");
    total = rows.length;
    stage = "LEIE_STAGE_FAILED";
    diagnostics.stage = "staging";
    logLeieDiagnostics(diagnostics);
    for (let i = 0; i * LEIE_CHUNK_ROWS < rows.length; i++) {
      const up = await db.storage
        .from("reference")
        .upload(
          stagePart(version, i),
          new Blob([JSON.stringify(rows.slice(i * LEIE_CHUNK_ROWS, (i + 1) * LEIE_CHUNK_ROWS))]),
          { upsert: true, contentType: "application/json" },
        );
      if (up.error) throw new Error("LEIE_STAGE_FAILED");
    }
    stage = "LEIE_PROGRESS_FAILED";
    diagnostics.stage = "progress";
    logLeieDiagnostics(diagnostics);
    const staged = await db.rpc("ref_reload_staged", {
      p_run: id,
      p_version: version,
      p_total: total,
    });
    if (staged.error) throw new Error("LEIE_PROGRESS_FAILED");
    logLeieDiagnostics(diagnostics);
    return {
      status: "staged",
      version,
      total,
      business_rows: parsed.businessRows,
      source_rows: parsed.sourceRows,
    };
  } catch (error) {
    const known = leieFailureCode(error);
    const code = known === "LEIE_RELOAD_FAILED" ? stage : known;
    if (error instanceof LeieRowError && error.counts) {
      diagnostics.source_rows = error.counts.sourceRows;
      diagnostics.row_count = error.counts.personRows;
      diagnostics.business_rows = error.counts.businessRows;
    }
    logLeieDiagnostics(diagnostics, error instanceof LeieRowError ? error : new Error(code));
    const failed = await db.rpc("ref_reload_fail", {
      p_run: id,
      p_code: leieFailureRecord(code, error, diagnostics.http_status),
    });
    if (failed.error) throw new Error("LEIE_FAILURE_RECORD_FAILED");
    await leieCleanup(db, version, total);
    throw new Error(code);
  }
}

/** One step of a pending reload. Returns null when nothing is pending. */
export async function leieAdvance(
  db: SupabaseClient,
): Promise<null | { done: boolean; version: string; rows: number }> {
  const claimed = await db.rpc("ref_reload_claim", { p_dataset: "leie" });
  if (claimed.error) throw new Error("LEIE_PROGRESS_FAILED");
  const d = claimed.data as {
    id: string;
    status: string;
    version: string | null;
    processed_rows: number;
    source_total: number | null;
    started_at: string;
    error_code?: string | null;
  } | null;
  if (!d) return null;
  const diagnostics: LeieDiagnostics = {
    stage: "progress",
    reload_id: d.id,
    row_count: d.source_total,
    processed_rows: d.processed_rows,
  };
  logLeieDiagnostics(diagnostics);
  if (d.status === "downloading") {
    if (Date.now() - new Date(d.started_at).getTime() < LEIE_STUCK_MS) return null;
    logLeieDiagnostics(diagnostics, new Error("LEIE_RELOAD_TIMEOUT"));
    await db.rpc("ref_reload_fail", { p_run: d.id, p_code: "LEIE_RELOAD_TIMEOUT" });
    throw new Error("LEIE_RELOAD_TIMEOUT");
  }
  const version = d.version,
    offset = d.processed_rows,
    total = d.source_total;
  if (!version || offset === null || !total) return null;
  try {
    if (
      d.error_code !== "LEIE_LIST_TOO_SMALL" &&
      d?.started_at &&
      Date.now() - new Date(d.started_at as string).getTime() > LEIE_STUCK_MS
    )
      throw new Error("LEIE_RELOAD_TIMEOUT");
    if (offset >= total) {
      diagnostics.stage = "activation";
      logLeieDiagnostics(diagnostics);
      const { data: rows, error } = await db.rpc("leie_activate", {
        p_version: version,
        p_total: total,
      });
      if (error) throw new Error(leieActivateReason(error.message));
      diagnostics.activated_rows = typeof rows === "number" ? rows : null;
      logLeieDiagnostics(diagnostics);
      // A committed small-list hold preserves staged rows until an admin reviews it.
      if (rows === null) return null;
      await leieCleanup(db, version, total);
      return { done: true, version, rows: rows as number };
    }
    const dl = await db.storage
      .from("reference")
      .download(stagePart(version, offset / LEIE_CHUNK_ROWS));
    if (dl.error || !dl.data) throw new Error("LEIE_PART_MISSING");
    diagnostics.stage = "body";
    diagnostics.content_type = dl.data.type;
    logLeieDiagnostics(diagnostics);
    let rows: Record<string, unknown>[];
    try {
      const bytes = new Uint8Array(await dl.data.arrayBuffer());
      diagnostics.bytes = bytes.byteLength;
      diagnostics.stage = "parse";
      logLeieDiagnostics(diagnostics);
      rows = JSON.parse(new TextDecoder().decode(bytes));
      if (!Array.isArray(rows)) throw new Error();
    } catch {
      throw new Error("LEIE_PART_INVALID");
    }
    // a retried part first removes its own earlier partial insert (rows are tagged by version + part offset)
    diagnostics.stage = "staging";
    logLeieDiagnostics(diagnostics);
    const tag = `${version}#${offset}`;
    const deleted = await db.from("ref_leie_staging").delete().eq("version", tag);
    if (deleted.error) throw new Error("LEIE_STAGE_FAILED");
    if (rows.length !== Math.min(LEIE_CHUNK_ROWS, total - offset))
      throw new Error("LEIE_FILE_INCOMPLETE");
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
      const r = await db
        .from("ref_leie_staging")
        .insert(rows.slice(i, i + INSERT_CHUNK).map((x) => ({ ...x, version: tag })));
      if (r.error) throw new Error("LEIE_STAGE_FAILED");
    }
    diagnostics.stage = "progress";
    const progress = await db.rpc("ref_reload_progress", {
      p_run: d.id,
      p_offset: offset + rows.length,
    });
    if (progress.error) throw new Error("LEIE_PROGRESS_FAILED");
    diagnostics.processed_rows = offset + rows.length;
    logLeieDiagnostics(diagnostics);
    return { done: false, version, rows: offset + rows.length };
  } catch (error) {
    const code = leieFailureCode(error);
    logLeieDiagnostics(diagnostics, new Error(code));
    const failed = await db.rpc("ref_reload_fail", {
      p_run: d.id,
      p_code: leieFailureRecord(code, error, diagnostics.http_status),
    });
    if (failed.error) throw new Error("LEIE_FAILURE_RECORD_FAILED");
    await leieCleanup(db, version, total);
    throw new Error(code);
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!,
    serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (token !== serviceKey) {
    const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: isAdmin } = await userDb.rpc("is_admin");
    if (!isAdmin) return json({ error: "Admins only (sign in with MFA)" }, 403);
  }
  let body: { dataset?: string; path?: string; version?: string; effective?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  if (!body.dataset) return json({ error: "dataset is required" }, 400);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const work = refresh(
    db,
    body.dataset,
    body.path ?? null,
    body.version ?? null,
    body.effective ?? null,
  ).catch(async (e) => {
    if (body.dataset === "leie") {
      const { sendReferenceFailure } = await import("./_shared/alerts.server");
      await sendReferenceFailure(
        db,
        "leie",
        "The OIG exclusion reload failed; the previous complete list remains in use.",
      ).catch(() => null);
    }
    return { error: e instanceof Error ? e.message : String(e) };
  });
  const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (rt) {
    rt.waitUntil(work);
    return json({ status: "started" }, 202);
  }
  return json(await work);
}

if (!Deno.env.get("REFRESH_TEST")) Deno.serve(handler);
