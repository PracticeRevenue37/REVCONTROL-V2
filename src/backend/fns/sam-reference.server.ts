// SAM.gov Exclusions daily public extract (one API call per day, not one per person).
// start: download the day's ZIP (falls back to yesterday's), keep individuals only, stage rows.
// chunk / finish: same versioned swap as the OIG reload — the current list stays until the new one is complete.
// The API key is read only inside download(); it is never logged, stored or returned.
import type { SupabaseClient } from "@supabase/supabase-js";
import { Unzip, UnzipInflate } from "fflate";

export const SAM_CHUNK_ROWS = 15000;
export const SAM_DAILY_CALL_CAP = 6; // personal key allows ~10/day; leave headroom
const INSERT_CHUNK = 1000;
const stagePath = (v: string, part: number) =>
  `_staging/sam-${v.replace(/[^A-Za-z0-9-]/g, "_")}-${part}.json`;
const partPaths = (v: string, total: number) =>
  Array.from({ length: Math.ceil(total / SAM_CHUNK_ROWS) }, (_, i) => stagePath(v, i));

export class SamError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

/** SAM file names use a 2-digit year + day-of-year (UTC), e.g. SAM_Exclusions_Public_Extract_V2_26301.ZIP */
export function samFileName(d: Date) {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const doy = Math.floor(
    (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - start) / 86400000,
  );
  return `SAM_Exclusions_Public_Extract_V2_${String(d.getUTCFullYear() % 100).padStart(2, "0")}${String(doy).padStart(3, "0")}.ZIP`;
}

const ymd = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

export type SamRow = {
  last_name: string;
  first_name: string;
  mid_name: string | null;
  npi: string | null;
  excl_type: string | null;
  excl_program: string | null;
  agency: string | null;
  active_date: string | null;
  termination_date: string | null;
  state: string | null;
  sam_number: string | null;
};

// Staged as compact arrays (column order below) to keep each reload step small.
const COLS = [
  "last_name",
  "first_name",
  "mid_name",
  "npi",
  "excl_type",
  "excl_program",
  "agency",
  "active_date",
  "termination_date",
  "state",
  "sam_number",
] as const;
type Packed = (string | null)[];

/** Streaming unzip + CSV reader; keeps active individuals only, as compact arrays (low memory). */
function samParser() {
  const out: Packed[] = [];
  let header: string[] | null = null,
    row: string[] = [],
    field = "",
    q = false,
    pendingQuote = false;
  const today = new Date().toISOString().slice(0, 10);
  const emit = () => {
    row.push(field);
    field = "";
    if (!header) {
      header = row.map((h) => h.trim());
      row = [];
      return;
    }
    const h = header,
      g = (n: string) => (row[h.indexOf(n)] ?? "").trim();
    if (g("Classification") === "Individual" && g("Last") && g("Record Status") !== "Inactive") {
      const term = ymd(g("Termination Date"));
      if (!term || term > today)
        out.push([
          g("Last"),
          g("First"),
          g("Middle") || null,
          g("NPI") || null,
          g("Exclusion Type") || null,
          g("Exclusion Program") || null,
          g("Excluding Agency") || null,
          ymd(g("Active Date")),
          term,
          g("State / Province") || null,
          g("SAM Number") || null,
        ]);
    }
    row = [];
  };
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (pendingQuote) {
        pendingQuote = false;
        if (ch === '"') {
          field += '"';
          continue;
        }
        q = false;
      }
      if (q) {
        if (ch === '"') pendingQuote = true;
        else field += ch;
        continue;
      }
      if (ch === '"') q = true;
      else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n") emit();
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
    done: () => {
      if (!found) throw new SamError("SAM_FILE_UNREADABLE");
      return out;
    },
  };
}

/** Whole-ZIP helper kept for tests and small files. */
export function samRowsFromZip(zip: Uint8Array): SamRow[] {
  const p = samParser();
  p.push(zip, true);
  return p.done().map((a) => Object.fromEntries(COLS.map((c, i) => [c, a[i]])) as SamRow);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callsToday(db: any) {
  const { count } = await db
    .from("audit_log")
    .select("id", { count: "exact", head: true })
    .eq("action", "ops:sam_api_call")
    .gte("at", new Date().toISOString().slice(0, 10));
  return count ?? 0;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function download(db: any, fileName: string): Promise<Packed[] | null> {
  const key = process.env["SAM_API_KEY"];
  if (!key) throw new SamError("SAM_KEY_MISSING");
  if ((await callsToday(db)) >= SAM_DAILY_CALL_CAP) throw new SamError("SAM_CALL_LIMIT");
  await db.from("audit_log").insert({ action: "ops:sam_api_call", entity: "ops" });
  const res = await fetch(
    `https://api.sam.gov/data-services/v1/extracts?api_key=${encodeURIComponent(key)}&fileName=${encodeURIComponent(fileName)}`,
    { signal: AbortSignal.timeout(45000), redirect: "follow" },
  ).catch(() => null);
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
    if (done) {
      parser.push(new Uint8Array(0), true);
      break;
    }
    if (first && value.length >= 2) {
      first = false;
      if (value[0] !== 0x50 || value[1] !== 0x4b) {
        const text = new TextDecoder().decode(value.slice(0, 400)).toLowerCase();
        await reader.cancel().catch(() => null);
        throw new SamError(
          /api[_ ]?key|forbidden|unauthori/.test(text) ? "SAM_KEY_REJECTED" : "SAM_DOWNLOAD_FAILED",
        );
      }
    }
    parser.push(value, false);
  }
  return parser.done();
}

type ReloadRun = {
  id: string;
  status: string;
  started_at: string;
  version: string | null;
  source_total: number | null;
  processed_rows: number;
};
const rpc = async (db: SupabaseClient, fn: string, args: Record<string, unknown>) => {
  const result = await db.rpc(fn, args);
  if (result.error) throw new SamError("SAM_PROGRESS_FAILED");
  return result.data;
};

async function fail(db: SupabaseClient, run: ReloadRun, e: unknown): Promise<never> {
  const code = e instanceof SamError ? e.code : "SAM_RELOAD_FAILED";
  await rpc(db, "ref_reload_fail", { p_run: run.id, p_code: code });
  if (run.source_total)
    await db.storage.from("reference").remove(partPaths(run.id, run.source_total));
  throw new SamError(code);
}

/** Only reserves a run; download and bounded imports happen on later worker ticks. */
export async function samStart(db: SupabaseClient) {
  const id = await rpc(db, "ref_reload_begin", { p_dataset: "sam" });
  return { id, status: id ? "queued" : "running" };
}

export async function samAdvance(
  db: SupabaseClient,
): Promise<null | { done: boolean; version: string; rows: number }> {
  const run = (await rpc(db, "ref_reload_claim", { p_dataset: "sam" })) as ReloadRun | null;
  if (!run) return null;
  try {
    if (Date.now() - new Date(run.started_at).getTime() > 2 * 3600000)
      throw new SamError("SAM_RELOAD_TIMEOUT");
    if (run.status === "downloading") {
      const now = new Date(),
        today = samFileName(now);
      let version = today,
        rows = await download(db, today);
      if (!rows) {
        version = samFileName(new Date(now.getTime() - 86400000));
        rows = await download(db, version);
      }
      if (!rows) throw new SamError("SAM_FILE_NOT_POSTED");
      if (rows.length < 10000) throw new SamError("SAM_FILE_INCOMPLETE");
      run.source_total = rows.length;
      for (let i = 0; i * SAM_CHUNK_ROWS < rows.length; i++) {
        const up = await db.storage
          .from("reference")
          .upload(
            stagePath(run.id, i),
            new Blob([JSON.stringify(rows.slice(i * SAM_CHUNK_ROWS, (i + 1) * SAM_CHUNK_ROWS))]),
            { upsert: true, contentType: "application/json" },
          );
        if (up.error) throw new SamError("SAM_STAGE_FAILED");
      }
      await rpc(db, "ref_reload_staged", {
        p_run: run.id,
        p_version: version,
        p_total: rows.length,
      });
      return { done: false, version, rows: 0 };
    }
    if (!run.version || !run.source_total) throw new SamError("SAM_PROGRESS_INVALID");
    if (run.processed_rows >= run.source_total) {
      const rows = (await rpc(db, "sam_activate", { p_run: run.id })) as number;
      await db.storage.from("reference").remove(partPaths(run.id, run.source_total));
      return { done: true, version: run.version, rows };
    }
    const offset = run.processed_rows;
    const dl = await db.storage
      .from("reference")
      .download(stagePath(run.id, Math.floor(offset / SAM_CHUNK_ROWS)));
    if (dl.error || !dl.data) throw new SamError("SAM_STAGE_MISSING");
    const packed = JSON.parse(await dl.data.text()) as Packed[];
    if (packed.length !== Math.min(SAM_CHUNK_ROWS, run.source_total - offset))
      throw new SamError("SAM_FILE_INCOMPLETE");
    const del = await db
      .from("ref_sam_staging")
      .delete()
      .eq("version", run.id)
      .eq("part_offset", offset);
    if (del.error) throw new SamError("SAM_INSERT_FAILED");
    for (let i = 0; i < packed.length; i += INSERT_CHUNK) {
      const rows = packed
        .slice(i, i + INSERT_CHUNK)
        .map((a) => ({
          ...Object.fromEntries(COLS.map((c, j) => [c, a[j]])),
          version: run.id,
          part_offset: offset,
        }));
      const inserted = await db.from("ref_sam_staging").insert(rows);
      if (inserted.error) throw new SamError("SAM_INSERT_FAILED");
    }
    await rpc(db, "ref_reload_progress", { p_run: run.id, p_offset: offset + packed.length });
    return { done: false, version: run.version, rows: offset + packed.length };
  } catch (e) {
    return fail(db, run, e);
  }
}
