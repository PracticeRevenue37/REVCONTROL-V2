// SAM.gov Exclusions daily public extract (one API call per day, not one per person).
// start: download the day's ZIP (falls back to yesterday's), keep individuals only, stage rows.
// chunk / finish: same versioned swap as the OIG reload — the current list stays until the new one is complete.
// The API key is read only inside download(); it is never logged, stored or returned.
import type { SupabaseClient } from "@supabase/supabase-js";
import { Unzip, UnzipInflate } from "fflate";

export const SAM_CHUNK_ROWS = 15000;
export const SAM_DAILY_CALL_CAP = 6; // personal key allows ~10/day; leave headroom
const INSERT_CHUNK = 1000;
const stagePath = (v: string, part: number) => `_staging/sam-${v.replace(/[^A-Za-z0-9-]/g, "_")}-${part}.json`;
const partPaths = (v: string, total: number) => Array.from({ length: Math.ceil(total / SAM_CHUNK_ROWS) }, (_, i) => stagePath(v, i));

export class SamError extends Error { constructor(public code: string) { super(code); } }

/** SAM file names use a 2-digit year + day-of-year (UTC), e.g. SAM_Exclusions_Public_Extract_V2_26301.ZIP */
export function samFileName(d: Date) {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const doy = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - start) / 86400000);
  return `SAM_Exclusions_Public_Extract_V2_${String(d.getUTCFullYear() % 100).padStart(2, "0")}${String(doy).padStart(3, "0")}.ZIP`;
}

const ymd = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

export type SamRow = { last_name: string; first_name: string; mid_name: string | null; npi: string | null; excl_type: string | null;
  excl_program: string | null; agency: string | null; active_date: string | null; termination_date: string | null; state: string | null; sam_number: string | null };

// Staged as compact arrays (column order below) to keep each reload step small.
const COLS = ["last_name", "first_name", "mid_name", "npi", "excl_type", "excl_program", "agency", "active_date", "termination_date", "state", "sam_number"] as const;
type Packed = (string | null)[];

/** Streaming unzip + CSV reader; keeps active individuals only, as compact arrays (low memory). */
function samParser() {
  const out: Packed[] = [];
  let header: string[] | null = null, row: string[] = [], field = "", q = false, pendingQuote = false;
  const today = new Date().toISOString().slice(0, 10);
  const emit = () => {
    row.push(field); field = "";
    if (!header) { header = row.map((h) => h.trim()); row = []; return; }
    const h = header, g = (n: string) => (row[h.indexOf(n)] ?? "").trim();
    if (g("Classification") === "Individual" && g("Last") && g("Record Status") !== "Inactive") {
      const term = ymd(g("Termination Date"));
      if (!term || term > today) out.push([g("Last"), g("First"), g("Middle") || null, g("NPI") || null, g("Exclusion Type") || null,
        g("Exclusion Program") || null, g("Excluding Agency") || null, ymd(g("Active Date")), term, g("State / Province") || null, g("SAM Number") || null]);
    }
    row = [];
  };
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (pendingQuote) { pendingQuote = false; if (ch === '"') { field += '"'; continue; } q = false; }
      if (q) { if (ch === '"') pendingQuote = true; else field += ch; continue; }
      if (ch === '"') q = true;
      else if (ch === ",") { row.push(field); field = ""; }
      else if (ch === "\n") emit();
      else if (ch !== "\r") field += ch;
    }
  };
  const dec = new TextDecoder("latin1");
  let found = false;
  const unzip = new Unzip((file) => {
    if (!/\.csv$/i.test(file.name) || found) return;
    found = true;
    file.ondata = (err, chunk, final) => {
      if (err) throw new SamError("SAM_FILE_UNREADABLE");
      feed(dec.decode(chunk, { stream: !final }));
      if (final && (field || row.length)) emit();
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  return {
    push: (chunk: Uint8Array, final: boolean) => unzip.push(chunk, final),
    done: () => { if (!found) throw new SamError("SAM_FILE_UNREADABLE"); return out; },
  };
}

/** Whole-ZIP helper kept for tests and small files. */
export function samRowsFromZip(zip: Uint8Array): SamRow[] {
  const p = samParser(); p.push(zip, true);
  return p.done().map((a) => Object.fromEntries(COLS.map((c, i) => [c, a[i]])) as SamRow);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callsToday(db: any) {
  const { count } = await db.from("audit_log").select("id", { count: "exact", head: true })
    .eq("action", "ops:sam_api_call").gte("at", new Date().toISOString().slice(0, 10));
  return count ?? 0;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function download(db: any, fileName: string): Promise<Packed[] | null> {
  const key = process.env["SAM_API_KEY"];
  if (!key) throw new SamError("SAM_KEY_MISSING");
  if ((await callsToday(db)) >= SAM_DAILY_CALL_CAP) throw new SamError("SAM_CALL_LIMIT");
  await db.from("audit_log").insert({ action: "ops:sam_api_call", entity: "ops" });
  const res = await fetch(`https://api.sam.gov/data-services/v1/extracts?api_key=${encodeURIComponent(key)}&fileName=${encodeURIComponent(fileName)}`,
    { signal: AbortSignal.timeout(120000), redirect: "follow" }).catch(() => null);
  if (!res) throw new SamError("SAM_DOWNLOAD_FAILED");
  if (res.status === 401 || res.status === 403) throw new SamError("SAM_KEY_REJECTED");
  if (res.status === 429) throw new SamError("SAM_CALL_LIMIT");
  if (res.status === 400 || res.status === 404) return null; // file not posted yet
  if (!res.ok) throw new SamError("SAM_DOWNLOAD_FAILED");
  // Stream the ZIP straight into the parser; holding the whole file and its rows at once exceeded the worker memory limit.
  if (!res.body) throw new SamError("SAM_DOWNLOAD_FAILED");
  const reader = res.body.getReader();
  const parser = samParser();
  let first = true;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) { parser.push(new Uint8Array(0), true); break; }
    if (first && value.length >= 2) {
      first = false;
      if (value[0] !== 0x50 || value[1] !== 0x4b) {
        const text = new TextDecoder().decode(value.slice(0, 400)).toLowerCase();
        await reader.cancel().catch(() => null);
        throw new SamError(/api[_ ]?key|forbidden|unauthori/.test(text) ? "SAM_KEY_REJECTED" : "SAM_DOWNLOAD_FAILED");
      }
    }
    parser.push(value, false);
  }
  return parser.done();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fail(db: any, version: string | null, e: unknown, total = 0): Promise<never> {
  if (version) { await db.from("ref_sam").delete().eq("version", version); if (total) await db.storage.from("reference").remove(partPaths(version, total)); }
  const code = e instanceof SamError ? e.code : "SAM_RELOAD_FAILED";
  await db.from("ref_datasets").upsert({ dataset: "sam", status: "failed", error: code }, { onConflict: "dataset" });
  throw e instanceof SamError ? e : new SamError(code);
}

/** Returns null when the current list is already the newest file (no API call made). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function samStart(db: any, now = new Date()) {
  const { data: cur } = await db.from("ref_datasets").select("version,status").eq("dataset", "sam").maybeSingle();
  const todayName = samFileName(now), yName = samFileName(new Date(now.getTime() - 86400000));
  if (cur?.status === "ok" && cur.version === todayName) return null;
  await db.from("ref_datasets").upsert({ dataset: "sam", status: "running", error: null }, { onConflict: "dataset" });
  try {
    let name = todayName, rows = await download(db, todayName);
    if (!rows) {
      if (cur?.version === yName) { await db.from("ref_datasets").upsert({ dataset: "sam", status: "ok", error: null }, { onConflict: "dataset" }); return null; }
      name = yName; rows = await download(db, yName);
    }
    if (!rows) throw new SamError("SAM_FILE_NOT_POSTED");
    if (rows.length < 10000) throw new SamError("SAM_FILE_INCOMPLETE");
    // One small staged file per chunk, so each later step reads only its own rows.
    for (let i = 0; i * SAM_CHUNK_ROWS < rows.length; i++) {
      const up = await db.storage.from("reference").upload(stagePath(name, i),
        new Blob([JSON.stringify(rows.slice(i * SAM_CHUNK_ROWS, (i + 1) * SAM_CHUNK_ROWS))], { type: "application/json" }), { upsert: true, contentType: "application/json" });
      if (up.error) throw new SamError("SAM_STAGE_FAILED");
    }
    return { version: name, total: rows.length };
  } catch (e) { return await fail(db, null, e); }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function samChunk(db: any, version: string, offset: number, total: number) {
  try {
    const dl = await db.storage.from("reference").download(stagePath(version, Math.floor(offset / SAM_CHUNK_ROWS)));
    if (dl.error || !dl.data) throw new SamError("SAM_STAGE_MISSING");
    const rows = (JSON.parse(await dl.data.text()) as Packed[]).map((a) => Object.fromEntries(COLS.map((c, i) => [c, a[i]])) as SamRow);
    if (offset === 0) await db.from("ref_sam").delete().eq("version", version);
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
      const r = await db.from("ref_sam").insert(rows.slice(i, i + INSERT_CHUNK).map((x) => ({ ...x, version })));
      if (r.error) throw new SamError("SAM_INSERT_FAILED");
    }
    const end = offset + rows.length;
    return { version, total, next: end >= total ? null : end };
  } catch (e) { return await fail(db, version, e, total); }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function samFinish(db: any, version: string, total: number) {
  try {
    const { count } = await db.from("ref_sam").select("*", { count: "exact", head: true }).eq("version", version);
    if (count !== total) throw new SamError("SAM_RELOAD_INCOMPLETE");
    const del = await db.from("ref_sam").delete().neq("version", version);
    if (del.error) throw new SamError("SAM_SWAP_FAILED");
    await db.storage.from("reference").remove(partPaths(version, total));
    await db.from("ref_datasets").upsert({ dataset: "sam", version, row_count: total, loaded_at: new Date().toISOString(), status: "ok", error: null },
      { onConflict: "dataset" });
    return { version, rows: total };
  } catch (e) { return await fail(db, version, e, total); }
}
