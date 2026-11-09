import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emPeerLabel } from "@/components/report/Cover";

// docs/golden_expected.json is the only golden source; the synthetic generator must ship it unchanged
// and its own computed data must still agree on every number the engine tests compare.
const root = join(__dirname, "..");
const docs = readFileSync(join(root, "docs", "golden_expected.json"), "utf8");
const dir = mkdtempSync(join(tmpdir(), "golden-src-"));
execFileSync("python3", [join(root, "tools", "generate_synthetic_data.py"), dir], {
  stdio: "ignore",
});
const golden = JSON.parse(docs);
const gen = JSON.parse(readFileSync(join(dir, "generated_answers.json"), "utf8"));

describe("golden expected results", () => {
  it("generator output copy is byte-identical to docs/golden_expected.json", () => {
    expect(readFileSync(join(dir, "golden_expected.json"), "utf8")).toBe(docs);
  });

  it("generated synthetic data matches the golden numbers the engine tests check", () => {
    expect(gen.totals).toEqual(golden.totals);
    for (const payer of ["Medicare", "Blue Cross"])
      expect(gen.denials[payer]).toEqual(golden.denials[payer]);
    expect(gen.modifier25_rate).toEqual(golden.modifier25_rate);
    expect(gen.ar.days_in_ar).toBe(golden.ar.days_in_ar);
    expect(gen.ar.ar_over_90_pct).toBe(golden.ar.ar_over_90_pct);
    expect(gen.underpayment.underpaid_lines).toBe(golden.underpayment.underpaid_lines);
    expect(gen.underpayment.variance_usd).toBe(golden.underpayment.variance_usd);
    for (const k of [
      "duplicate_lines",
      "missing_dx_lines",
      "derm_two_primary_biopsies_claims",
      "derm_17004_with_17000_claims",
    ])
      expect(gen.hygiene[k]).toBe(golden.hygiene[k]);
  });
});

describe("E/M benchmark label", () => {
  it("takes the year from the benchmark dataset version", () => {
    expect(emPeerLabel("CMS Physician & Other Practitioners 2024 (8 specialties)")).toBe(
      "CMS peer distribution (2024)",
    );
    expect(emPeerLabel("CMS Physician & Other Practitioners 2025")).toBe(
      "CMS peer distribution (2025)",
    );
    expect(emPeerLabel(null)).toBe("CMS peer distribution");
  });
});
