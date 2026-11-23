import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { parseDrafts } from "@/backend/fns/claim-scrubber.server";

it("keeps ten TEST claims and planted issues intact through the real draft parser", async () => {
  const dir = mkdtempSync(join(tmpdir(), "summit-scrub-download-"));
  try {
    const path = join(dir, "summit-test.837");
    execFileSync("python3", ["tools/generate_summit_scrubber_837.py", path]);
    const text = readFileSync(path, "utf8");
    const claims = await parseDrafts(new TextEncoder().encode(text));
    expect(claims).toHaveLength(10);
    expect(claims.every((c) => c.rendering_npi === "1234567893")).toBe(true);
    expect(claims.every((c) => c.claim_number.startsWith("SUMMIT-TEST-SCRUB-"))).toBe(true);
    const missingModifier = claims.find((c) => c.claim_number === "SUMMIT-TEST-SCRUB-01");
    expect(missingModifier?.lines.map((l) => [l.cpt, l.modifiers])).toEqual([["99213", []], ["17000", []]]);
    expect(claims.find((c) => c.claim_number === "SUMMIT-TEST-SCRUB-02")?.lines[0]?.icd10).toEqual([]);
    const duplicate = claims.find((c) => c.claim_number === "SUMMIT-TEST-SCRUB-03")?.lines;
    expect(duplicate).toHaveLength(2);
    expect(duplicate?.map((l) => [l.cpt, l.dos, l.modifiers])).toEqual([["99213", "2026-11-03", []], ["99213", "2026-11-03", []]]);
    expect(claims.find((c) => c.claim_number === "SUMMIT-TEST-SCRUB-04")?.lines[0]?.modifiers).toEqual(["25"]);
    expect(claims.find((c) => c.claim_number === "SUMMIT-TEST-SCRUB-05")?.lines[0]?.units).toBe(20);
    const segments = text.trim().split("~").map((s) => s.trim()).filter(Boolean);
    const start = segments.findIndex((s) => s.startsWith("ST*"));
    const end = segments.findIndex((s) => s.startsWith("SE*"));
    expect(Number(segments[end]?.split("*")[1])).toBe(end - start + 1);
    expect(segments[0]?.split("*")[15]).toBe("T");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});