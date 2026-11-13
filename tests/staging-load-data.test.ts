import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generateLoadData, LOAD_LINES, PART_BYTES, SET_BYTES, normalizedParseMs } from "../tools/synthetic-load-data";
import { submitTwenty, validateLoadAccounts } from "../tools/load-test-rules";

const dirs: string[] = [];
const original = process.env.APP_ENV;
afterEach(async () => {
  if (original === undefined) delete process.env.APP_ENV; else process.env.APP_ENV = original;
  await Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true })));
});
describe("staging-only synthetic load rules (no network)", () => {
  it("refuses generation before creating files outside staging", async () => {
    process.env.APP_ENV = "production";
    await expect(generateLoadData("/tmp/must-not-create-synthetic-data", { lines: 1 })).rejects.toThrow("APP_ENV");
  });
  it("uses the requested 100000 lines, decimal 1 GB and parts under 50 MB", () => {
    expect(LOAD_LINES).toBe(100_000); expect(SET_BYTES).toBe(1_000_000_000); expect(PART_BYTES).toBe(50_000_000);
  });
  it("streams complete records with repeated headers and globally unique IDs", async () => {
    process.env.APP_ENV = "staging";
    const dir = await mkdtemp(join(tmpdir(), "synthetic-boundary-")); dirs.push(dir);
    const result = await generateLoadData(dir, { lines: 30, partBytes: 600 });
    expect(result.totalLines).toBe(30); expect(result.parts.length).toBeGreaterThan(1);
    const rows: string[] = [];
    for (const part of result.parts) {
      const text = await readFile(join(dir, part.file), "utf8");
      expect(Buffer.byteLength(text)).toBe(part.bytes); expect(part.bytes).toBeLessThanOrEqual(600);
      expect(text.endsWith("\r\n")).toBe(true);
      rows.push(...text.trimEnd().split("\r\n").slice(1));
    }
    expect(new Set(rows.map(row => row.split(",")[0])).size).toBe(30);
  });
  it("byte target never ends midway through a claim", async () => {
    process.env.APP_ENV = "staging";
    const dir = await mkdtemp(join(tmpdir(), "synthetic-byte-")); dirs.push(dir);
    const result = await generateLoadData(dir, { bytes: 2000, partBytes: 600 });
    expect(result.totalBytes).toBeGreaterThanOrEqual(2000);
    expect(result.totalBytes).toBeLessThan(2200);
    expect(result.parts.every(p => p.bytes <= 600 && p.lines > 0)).toBe(true);
  });
  it("normalizes actual parse duration to 100000 lines", () => {
    expect(normalizedParseMs(2000, 200_000)).toBe(1000);
    expect(() => normalizedParseMs(2000, 0)).toThrow();
  });
  it("submits exactly 20 starts before waiting for any completion", async () => {
    let entered = 0;
    const resolvers: (() => void)[] = [];
    const pending = submitTwenty(Array.from({ length: 20 }, (_, i) => i), async () => {
      entered++;
      await new Promise<void>(resolve => resolvers.push(resolve));
      return true;
    });
    expect(entered).toBe(20); resolvers.forEach(resolve => resolve());
    expect((await pending).length).toBe(20);
    await expect(submitTwenty([1], async () => true)).rejects.toThrow();
  });
  it("rejects duplicate practice accounts and non-generator provenance", () => {
    const accounts = Array.from({ length: 20 }, (_, i) => ({ email: `load${i}@example.test`, password: "synthetic-test-only", org_id: `00000000-0000-0000-0000-${String(i).padStart(12,"0")}`, synthetic_generator: "tools/generate_synthetic_data.py" }));
    expect(() => validateLoadAccounts(accounts)).not.toThrow();
    expect(() => validateLoadAccounts(accounts.map(a => ({ ...a, org_id: accounts[0].org_id })))).toThrow();
    expect(() => validateLoadAccounts(accounts.map(a => ({ ...a, synthetic_generator: "live" })))).toThrow();
  });
});