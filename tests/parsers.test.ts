// bun test tests/parsers.test.ts
// Parser tests (PRD 16.3) on the golden synthetic dataset from tools/generate_synthetic_data.py.
// Pure parsing only: no database, no network. The dataset is regenerated into a temp folder (seed 42, deterministic).
import { beforeAll, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isDenied,
  parse835,
  parse837P,
  parseCsv,
  x12Type,
  mapColumns,
  tokenizeX12,
} from "../src/backend/fns/parse-file.server";
import { renderingProvidersFromSegments } from "../src/lib/npi-registry";

let dir = "";
let golden: {
  totals: { claims: number; claim_lines: number };
  denials: Record<string, { billed_usd: number; denied_lines: number }>;
};
const read = (f: string) => readFileSync(join(dir, f), "utf8");

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "rcm-golden-"));
  execFileSync(
    "python3",
    [join(import.meta.dir, "..", "tools", "generate_synthetic_data.py"), dir],
    { stdio: "ignore" },
  );
  golden = JSON.parse(read("golden_expected.json"));
});

test("837P: claim and line counts match the golden totals", () => {
  const text = read("claims_837p.txt");
  expect(x12Type(text)).toBe("837P");
  const claims = parse837P(text);
  expect(claims.length).toBe(golden.totals.claims);
  const lines = claims.reduce((n, c) => n + c.lines.length, 0);
  expect(lines).toBe(golden.totals.claim_lines);
  const first = claims[0];
  expect(String(first.claim_number)).toMatch(/^CLM\d+$/);
  expect(first.lines[0].cpt).toMatch(/^\d{5}$/);
});

test("835: one payment record per claim line; denied lines match golden", () => {
  const text = read("remittance_835.txt");
  expect(x12Type(text)).toBe("835");
  const recs = parse835(text);
  expect(recs.length).toBe(golden.totals.claim_lines);
  const billed = recs.reduce((s, r) => s + Number(r.billed ?? 0), 0);
  const goldBilled = golden.denials.Medicare.billed_usd + golden.denials["Blue Cross"].billed_usd;
  expect(Math.round(billed * 100) / 100).toBeCloseTo(goldBilled, 2);
  const denied = recs.filter((r) => isDenied(r.paid, r.carcs, r.status)).length;
  expect(denied).toBe(
    golden.denials.Medicare.denied_lines + golden.denials["Blue Cross"].denied_lines,
  );
});

test("CSV: charge detail rows, columns map automatically", () => {
  const rows = parseCsv(read("charge_detail.csv"));
  expect(rows.length - 1).toBe(golden.totals.claim_lines);
  const m = mapColumns(rows, "charge_detail");
  expect(m).toBeTruthy();
  expect(m.missing ?? []).toEqual([]);
});

test("CSV: quoted fields, escaped quotes and CRLF", () => {
  expect(parseCsv('a,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([
    ["a", "b"],
    ["x, y", 'he said "hi"'],
  ]);
});

test("837P: rendering providers are found once per NPI and the group NPI is never one of them", () => {
  const { segments } = tokenizeX12(read("claims_837p.txt"));
  const { rows } = renderingProvidersFromSegments(segments);
  expect(rows).toEqual([
    { npi: "1111111111", name: "Alice Smith" },
    { npi: "2222222222", name: "Bob Lee" },
  ]);
  expect(rows.some((r) => r.npi === "1999999999")).toBe(false);
  // Every claim's rendering NPI is covered, so no claim is left "Provider not found" once they are added.
  const rendering = new Set(parse837P(read("claims_837p.txt")).map((c) => c.rendering_npi));
  expect([...rendering].sort()).toEqual(rows.map((r) => r.npi).sort());
});
