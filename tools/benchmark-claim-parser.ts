import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { assertStaging } from "./test-target";
import { normalizedParseMs, PART_BYTES, type Part } from "./synthetic-load-data";

assertStaging();
const [manifestPath, output] = process.argv.slice(2);
if (!manifestPath || !output) throw new Error("Usage: bun tools/benchmark-claim-parser.ts MANIFEST PRIVATE_RESULTS_JSON");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { synthetic_generator: string; parts: Part[] };
if (manifest.synthetic_generator !== "tools/synthetic-load-data.ts" || !manifest.parts?.length)
  throw new Error("BLOCKED: generated synthetic manifest required");
// Import only after staging refusal; do not invoke the ingestion handler or any server operation.
const { parseCsv, mapColumns } = await import("../src/backend/fns/parse-file.server");
const records: { part: number; bytes: number; lines: number; parse_ms: number; ms_per_100000_lines: number }[] = [];
for (const [index, part] of manifest.parts.entries()) {
  if (!/^synthetic-claims-\d{3,}\.csv$/.test(part.file) || part.bytes > PART_BYTES || part.lines < 1)
    throw new Error("BLOCKED: invalid fixture part");
  const path = resolve(join(dirname(manifestPath), part.file));
  if (statSync(path).size !== part.bytes) throw new Error("BLOCKED: fixture byte mismatch");
  const buffer = readFileSync(path);
  if (createHash("sha256").update(buffer).digest("hex") !== part.sha256)
    throw new Error("BLOCKED: fixture hash mismatch");
  const text = buffer.toString("utf8");
  const start = performance.now();
  const rows = parseCsv(text);
  const mapping = mapColumns(rows, "charge_detail");
  const elapsed = performance.now() - start;
  if (rows.length - 1 !== part.lines || !mapping || mapping.missing?.length)
    throw new Error("FAIL: parser count or required-column mismatch");
  records.push({ part: index + 1, bytes: part.bytes, lines: part.lines, parse_ms: elapsed,
    ms_per_100000_lines: normalizedParseMs(elapsed, part.lines) });
}
writeFileSync(output, JSON.stringify({ mode: "local-real-parser-only", records }, null, 2), { mode: 0o600 });
console.log(`Measured ${records.length} parts sequentially; no ingestion or hosted performance claimed.`);