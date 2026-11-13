import { createHash } from "node:crypto";
import { mkdir, open, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { assertStaging } from "./test-target";

export const LOAD_LINES = 100_000;
export const SET_BYTES = 1_000_000_000;
export const PART_BYTES = 50_000_000;
export const LOAD_HEADER = "Claim Number,Line Number,Patient Account,Date of Service,Rendering NPI,Payer,CPT,Charge,Units,ICD10\r\n";
export const loadRow = (i: number) => `SYNLOAD${String(i).padStart(12, "0")},1,SYNACCT${String(i).padStart(12, "0")},2026-09-15,1245319599,Synthetic Load Payer,99213,100.00,1,L70.0\r\n`;

export type Part = { file: string; bytes: number; lines: number; sha256: string };
export function normalizedParseMs(elapsedMs: number, lines: number) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || !Number.isSafeInteger(lines) || lines < 1)
    throw new Error("Invalid parse measurement");
  return elapsedMs * LOAD_LINES / lines;
}

/** Bounded record streaming; no whole-set buffer and no incomplete CSV records. */
export async function generateLoadData(directory: string, options: { lines?: number; bytes?: number; partBytes?: number } = {}) {
  assertStaging();
  const partBytes = options.partBytes ?? PART_BYTES;
  const lines = options.lines;
  const bytes = options.bytes;
  if ((lines === undefined) === (bytes === undefined) || !Number.isSafeInteger(partBytes)
      || partBytes > PART_BYTES || partBytes < Buffer.byteLength(LOAD_HEADER + loadRow(1))
      || (lines !== undefined && (!Number.isSafeInteger(lines) || lines < 1))
      || (bytes !== undefined && (!Number.isSafeInteger(bytes) || bytes < 1)))
    throw new Error("Invalid generation bounds");
  await mkdir(directory, { recursive: true });
  let totalBytes = 0, totalLines = 0;
  const parts: Part[] = [];
  while (lines !== undefined ? totalLines < lines : totalBytes < (bytes ?? 0)) {
    const file = `synthetic-claims-${String(parts.length + 1).padStart(3, "0")}.csv`;
    const handle = await open(join(directory, file), "wx", 0o600);
    const hash = createHash("sha256");
    let size = 0, count = 0;
    async function append(data: string) {
      const buffer = Buffer.from(data);
      let offset = 0;
      while (offset < buffer.length) {
        const written = await handle.write(buffer, offset, buffer.length - offset);
        if (written.bytesWritten === 0) throw new Error("Synthetic write failed");
        offset += written.bytesWritten;
      }
      hash.update(buffer); size += buffer.length; totalBytes += buffer.length;
    }
    try {
      await append(LOAD_HEADER);
      // Batch at most ~1 MB to avoid one filesystem operation per claim line.
      let batch = "", batchBytes = 0;
      while (lines !== undefined ? totalLines < lines : totalBytes + batchBytes < (bytes ?? 0)) {
        const row = loadRow(totalLines + 1);
        const length = Buffer.byteLength(row);
        if (size + batchBytes + length > partBytes) break;
        batch += row; batchBytes += length; count++; totalLines++;
        if (batchBytes >= 1_000_000) { await append(batch); batch = ""; batchBytes = 0; }
      }
      if (batch) await append(batch);
      if (!count) throw new Error("No complete claim fits in part");
    } finally { await handle.close(); }
    parts.push({ file, bytes: size, lines: count, sha256: hash.digest("hex") });
  }
  const manifest = { synthetic_generator: "tools/synthetic-load-data.ts", schema: 1, totalBytes, totalLines, partBytes, parts };
  await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest, null, 2), { flag: "wx", mode: 0o600 });
  return manifest;
}

if (import.meta.main) {
  assertStaging();
  const [mode, directory] = process.argv.slice(2);
  if (!directory || !["100k", "1gb"].includes(mode ?? "")) throw new Error("Usage: bun tools/synthetic-load-data.ts 100k|1gb PRIVATE_OUTPUT_DIR");
  await generateLoadData(directory, mode === "100k" ? { lines: LOAD_LINES } : { bytes: SET_BYTES });
  console.log("Synthetic fixture and numeric manifest generated; no target contacted.");
}