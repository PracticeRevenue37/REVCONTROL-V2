import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Static checks for migration 0204 (fix_templates only). Nothing here connects to a database.
const plain = readFileSync("docs/0204_fix_templates_next_step.sql", "utf8");
const run = readFileSync("docs/0204_FIX_TEMPLATES_NEXT_STEP_RUN.sql", "utf8");
const sha = createHash("sha256").update(readFileSync("docs/0204_fix_templates_next_step.sql")).digest("hex");
const active = run.slice(0, run.indexOf("/* UNDO:"));
const undo = run.slice(run.indexOf("/* UNDO:"));

const refresh = readFileSync("docs/WILLOW_CREEK_FIX_TEXT_REFRESH_RUN.sql", "utf8");

describe("Willow Creek Next step refresh (not a migration)", () => {
  it("is one transaction that stops on every mismatch and updates only one run's findings", () => {
    expect(refresh.match(/^BEGIN;$/gm)).toHaveLength(1);
    expect(refresh.match(/^COMMIT;$/gm)).toHaveLength(1);
    expect(refresh).toContain("hash = 'f895067ac5d33e440b88fe441e8871fb9c4a8a3abb5001f788ed17d53f80c3c3'");
    expect(refresh).toContain("STOP: apply 0204 first");
    expect(refresh).toContain("STOP: target is not Willow Creek TEST");
    expect(refresh).toContain("STOP: finding rows");
    expect(refresh).toContain("STOP: updated % rows, expected %");
    const updates = refresh.match(/UPDATE findings\s+SET[^;]*;/g) ?? [];
    expect(updates).toHaveLength(1);
    expect(updates[0]).toContain("WHERE run_id = v_run");
    expect(updates[0]).toContain("replace(public.fix_for(engine, category), 'specialty procedure coding rules', v_spec || ' procedure coding rules')");
    expect(refresh).toContain("lower(coalesce(nullif(btrim(split_part(o.specialty, '/', 1)), ''), 'specialty'))");
    expect(refresh.match(/r\.unpublished_at IS NULL/g)).toHaveLength(2);
  });

  it("does not journal, grant, or name the sandbox role", () => {
    expect(refresh).not.toMatch(/INSERT INTO drizzle|GRANT|REVOKE|sandbox_exec|DELETE FROM drizzle/);
  });
});

describe("0204 fix templates", () => {
  it("embeds the plain body verbatim and the journal hash is the plain file's SHA-256", () => {
    expect(run).toContain(plain);
    expect(sha).toBe("f895067ac5d33e440b88fe441e8871fb9c4a8a3abb5001f788ed17d53f80c3c3");
    expect(active).toContain(`VALUES ('${sha}', 1798115492601);`);
  });

  it("guards the journal at 204 rows and the 0203 last row, then records 0204", () => {
    expect(active).toContain("<> 204");
    expect(active).toContain("IS DISTINCT FROM 1798029092601");
  });

  it("uses LF endings only", () => {
    expect(plain.includes("\r")).toBe(false);
    expect(run.includes("\r")).toBe(false);
  });

  it("gives every UPDATE and DELETE a WHERE clause", () => {
    const statements = active.split(";").filter((s) => /\b(UPDATE|DELETE)\b/.test(s));
    expect(statements.length).toBeGreaterThan(0);
    for (const s of statements) expect(s).toMatch(/\bWHERE\b/);
  });

  it("changes no grants, names no sandbox role, and adds no functions", () => {
    expect(run).not.toMatch(/\b(GRANT|REVOKE)\b/);
    expect(run).not.toContain("sandbox_exec");
    expect(run).not.toMatch(/CREATE (OR REPLACE )?FUNCTION/);
  });

  it("only changes the two engine-level fallbacks, and their new text names no other category's advice", () => {
    const updates = [...plain.matchAll(/UPDATE public\.fix_templates[\s\S]*?WHERE engine = '(\w+)' AND category = '\*';/g)];
    expect(updates.map((m) => m[1])).toEqual(["modifiers", "hygiene"]);
    expect(plain).toContain("Check each modifier against the payer rule");
    expect(plain).toContain("Review the flagged claim lines and correct the billing workflow that produced them.");
  });

  it("inserts exact templates with DO NOTHING so reviewer-edited rows are kept", () => {
    expect(plain).toContain("ON CONFLICT (engine, category) DO NOTHING;");
    expect(plain).not.toContain("DO UPDATE");
    const keys = [...plain.matchAll(/^  \('([a-z_0-9]+)', '([a-z_0-9]+)', '/gm)].map((m) => `${m[1]}/${m[2]}`);
    expect(keys).toHaveLength(43);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("modifiers/global_period");
    expect(keys).toContain("hygiene/timely_filing_risk");
  });

  it("undo deletes only the exact 0204 rows (engine, category and text), never by key alone", () => {
    const rows = [...plain.matchAll(/^  \('([a-z_0-9]+)', '([a-z_0-9]+)', '((?:[^']|'')*)'\)/gm)];
    expect(rows).toHaveLength(43);
    expect(undo).toContain("DELETE FROM public.fix_templates WHERE (engine, category, text) IN (");
    for (const m of rows) expect(undo).toContain(`('${m[1]}', '${m[2]}', '${m[3]}')`);
    expect(undo).not.toMatch(/DELETE FROM public\.fix_templates WHERE \(engine, category\) IN/);
    expect(undo).toContain("Audit a sample of modifier 25 visits for separate documentation.");
    expect(undo).toContain("Fix charge-entry workflow and add duplicate checks.");
    expect(undo).toMatch(/AND text = 'Check each modifier against the payer rule/);
  });
});
