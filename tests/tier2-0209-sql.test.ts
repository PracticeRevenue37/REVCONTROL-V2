import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Static checks for docs/0209_* (run file, not applied by the agent). They never connect to a database.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const sha256 = (s: string) => createHash("sha256").update(Buffer.from(s, "utf8")).digest("hex");
const md5 = (s: string) => createHash("md5").update(Buffer.from(s, "utf8")).digest("hex");

const RUN_ID = "ca156e39-0521-4008-a27a-b92f8334924d";
const APPLIED_0208_SHA = "c96597ac5b4d3616d09c55f52d5e3cd5c08579dfc96551549484a40d74eb95e0";
const FUNC_HEAD = "CREATE OR REPLACE FUNCTION public.create_chart_findings(";

const plain = read("docs/0209_tier2_titles_fixtext.sql");
const run = read("docs/0209_TIER2_TITLES_FIXTEXT_RUN.sql");
const base = read("docs/0208_tier2_buckets.sql");

// The 0208 create_chart_findings block and its prosrc (the text between the dollar quotes).
function blockOf(text: string): string {
  const s = text.indexOf(FUNC_HEAD);
  const e = text.indexOf("end $function$;", s) + "end $function$;".length;
  return text.slice(s, e);
}
function prosrcOf(block: string): string {
  const a = block.indexOf("AS $function$") + "AS $function$".length;
  return block.slice(a, block.indexOf("$function$", a));
}
const block0208 = blockOf(base);
const body0208 = prosrcOf(block0208);
const FIX = "coalesce(nullif(nullif(lower(btrim(v_sup)), 'undetermined'), ''), v_billed)";

describe("0209 run file: journal and apply guard", () => {
  it("is marked UNAPPLIED and runs forward only", () => {
    expect(run.split("\n")[0]).toBe(
      "-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.",
    );
  });

  it("guards on 209 journal rows and the 0208 max created_at", () => {
    expect(run).toContain(
      "<> 209 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798461092601",
    );
    expect(run).toContain("STOP: apply 0208 first (209 journal rows)");
  });

  it("inserts the sha256 of the plain file with created_at 1798547492601", () => {
    expect(run).toContain(
      `INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('${sha256(plain)}', 1798547492601);`,
    );
  });

  it("embeds the plain file byte for byte", () => {
    expect(run).toContain(plain);
  });

  it("uses LF endings only and ASCII characters", () => {
    for (const text of [plain, run]) {
      expect(text).not.toContain("\r");
      expect(/^[\x00-\x7f]*$/.test(text)).toBe(true);
    }
  });

  it("has one closing block comment, at the end, which holds the UNDO", () => {
    expect(run.split("*/").length - 1).toBe(1);
    expect(run.trimEnd().endsWith("*/")).toBe(true);
    expect(run.indexOf("/* UNDO")).toBeGreaterThan(run.indexOf("\nCOMMIT;\n"));
  });
});

describe("0209 pins the applied 0208 bodies", () => {
  it("the 0208 plain file is the applied version (sha256 pinned)", () => {
    expect(sha256(base)).toBe(APPLIED_0208_SHA);
  });

  it("the 0208 run file is marked APPLIED (journal 209)", () => {
    const first = read("docs/0208_TIER2_BUCKETS_RUN.sql").split("\n")[0];
    expect(first).toBe("-- APPLIED (journal 209)");
  });

  it("preflight checks the md5 of the live 0208 create_chart_findings body", () => {
    expect(plain).toContain(
      `IS DISTINCT FROM '${md5(body0208)}' THEN RAISE EXCEPTION 'STOP: create_chart_findings is not the 0208 body'`,
    );
  });

  it("the undo guard checks the md5 of the 0209 body that it replaces", () => {
    const block = blockOf(plain);
    const body = prosrcOf(block);
    expect(run).toContain(
      `IS DISTINCT FROM '${md5(body)}' THEN RAISE EXCEPTION 'STOP: create_chart_findings is not the 0209 body'`,
    );
    expect(md5(body)).not.toBe(md5(body0208));
  });
});

describe("0209 fix text", () => {
  it("an undetermined, blank or null supported code uses the billed code's CPT family", () => {
    expect(plain).toContain(`public.fix_for('chart_review', 'em_level', ${FIX})`);
    expect(plain).toContain(`public.fix_for('chart_review', 'procedure', ${FIX})`);
    expect(plain).toContain("lower(btrim(v_sup)), 'undetermined'");
  });

  it("no fix call in the plain file uses the raw supported code", () => {
    expect(plain).not.toContain("coalesce(v_sup, v_billed)");
  });
});

describe("0209 undercode titles and severity", () => {
  it("an undercoding E/M is titled as an opportunity, before the 'not supported' title", () => {
    const opp = plain.indexOf(
      "when v_cls->>'bucket' = 'undercode' then format('E/M billed %s, documentation supports %s'",
    );
    const unsupported = plain.indexOf("format('E/M %s not supported by the note', v_billed)");
    expect(opp).toBeGreaterThan(0);
    expect(opp).toBeLessThan(unsupported);
  });

  it("an undercoding procedure is titled as an opportunity, before the 'not supported' title", () => {
    const opp = plain.indexOf(
      "when v_cls->>'bucket' = 'undercode' then format('Procedure billed %s, documentation supports %s'",
    );
    const unsupported = plain.indexOf("format('Procedure %s not supported by the note', v_billed)");
    expect(opp).toBeGreaterThan(0);
    expect(opp).toBeLessThan(unsupported);
  });

  it("undercoding is low severity for E/M and procedure findings, and other severities are unchanged", () => {
    const sev =
      "(case when v_cls->>'bucket' = 'undercode' then 'low' when v_var = 'unsupported' then 'high' else 'medium' end)::severity";
    expect(plain.split(sev).length - 1).toBe(2);
  });
});

describe("0209 recompute scope, backup and post-check", () => {
  const recompute = plain.slice(
    plain.indexOf("DO $recompute$"),
    plain.indexOf("END\n$recompute$;"),
  );

  it("recomputes only run ca156e39 in a test organization waiting in QA", () => {
    expect(recompute).toContain(`v_run uuid := '${RUN_ID}'`);
    expect(recompute).toContain("r.tier = 2 AND r.status = 'complete' AND o.is_test");
  });

  it("backs up the findings before the first change", () => {
    const backup = recompute.indexOf("INSERT INTO public.tier2_0209_backup");
    const loop = recompute.indexOf("FOR f IN");
    expect(backup).toBeGreaterThan(0);
    expect(backup).toBeLessThan(loop);
  });

  it("changes only title, severity and fix_recommendation (no dollars, direction, buckets or scores)", () => {
    expect(recompute).toContain("UPDATE findings SET");
    expect(recompute).not.toMatch(/dollar_impact\s*=/);
    expect(recompute).not.toMatch(/direction\s*=/);
    expect(recompute).not.toContain("evidence =");
    expect(recompute).not.toContain("tier2_score_run");
    expect(recompute).not.toContain("provider_scores");
  });

  it("does not retitle a coder-edited finding", () => {
    expect(recompute).toContain("position(' (coder: ' in coalesce(f.title, '')) = 0");
  });

  it("stops if any undercode finding is not low severity after the recompute", () => {
    expect(recompute).toContain(
      "STOP: an undercode finding is not low severity after the recompute",
    );
  });

  it("every UPDATE in the plain and run files has a WHERE clause", () => {
    for (const text of [plain, run]) {
      const updates = text
        .split(";")
        .map((s) => s.trim())
        .filter((s) => /^UPDATE\s/i.test(s));
      expect(updates.length).toBeGreaterThan(0);
      for (const u of updates) expect(u).toMatch(/\bwhere\b/i);
    }
  });

  it("the backup table is service role only with RLS on", () => {
    expect(plain).toContain("CREATE TABLE IF NOT EXISTS public.tier2_0209_backup");
    expect(plain).toContain("ALTER TABLE public.tier2_0209_backup ENABLE ROW LEVEL SECURITY;");
    expect(plain).toContain(
      "REVOKE ALL ON TABLE public.tier2_0209_backup FROM PUBLIC, anon, authenticated;",
    );
    expect(plain).toContain("GRANT ALL ON TABLE public.tier2_0209_backup TO service_role;");
  });
});

describe("0209 grants checks", () => {
  it("pre and post checks cover the 0208 function set, including create_chart_findings", () => {
    expect(plain).toContain("DO $grants_pre$");
    expect(plain).toContain("DO $grants_post$");
    expect(plain).toContain("('public.create_chart_findings(uuid,uuid)', false, false, true)");
    expect(plain).toContain("('public.tier2_score_run(uuid)', false, false, true)");
    expect(plain).toContain("('public.fix_for(text,text,text)', false, false, true)");
  });

  it("post-check: the backup table is not readable or writable by anon or authenticated", () => {
    expect(plain).toContain("DO $post_tables$");
    expect(plain).toContain("'public.tier2_0209_backup', 'SELECT'");
    expect(plain).toContain("'public.tier2_0209_backup', 'INSERT'");
  });
});

describe("0209 undo", () => {
  const undo = run.slice(run.indexOf("/* UNDO"));

  it("is guarded on 210 journal rows, the 0209 created_at and the 0209 body", () => {
    expect(undo).toContain(
      "<> 210 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798547492601",
    );
    expect(undo).toContain(
      `IS DISTINCT FROM '${md5(prosrcOf(blockOf(plain)))}' THEN RAISE EXCEPTION 'STOP: create_chart_findings is not the 0209 body'`,
    );
  });

  it("restores the 0208 create_chart_findings body exactly", () => {
    expect(undo).toContain(block0208);
  });

  it("restores title, severity and fix text from the backup, scoped to run ca156e39", () => {
    expect(undo).toContain(
      "UPDATE findings fi SET title = b.row_data->>'title', severity = (b.row_data->>'severity')::severity,",
    );
    expect(undo).toContain("fix_recommendation = b.row_data->>'fix_recommendation'");
    expect(undo).toContain(
      `b.kind = 'finding' AND b.run_id = '${RUN_ID}' AND fi.id = (b.row_data->>'id')::uuid AND fi.run_id = '${RUN_ID}';`,
    );
  });

  it("removes only its own journal row, with WHERE", () => {
    expect(undo).toContain(
      `DELETE FROM drizzle.__drizzle_migrations WHERE hash = '${sha256(plain)}' AND created_at = 1798547492601;`,
    );
  });
});

describe("0209 replaces only create_chart_findings", () => {
  it("the plain file defines one function, the create_chart_findings body", () => {
    expect(plain.split(FUNC_HEAD).length - 1).toBe(1);
    expect(plain).not.toContain("CREATE OR REPLACE FUNCTION public.qa_decide");
    expect(plain).not.toContain("CREATE OR REPLACE FUNCTION public.tier2_");
    expect(plain).not.toContain("CREATE OR REPLACE FUNCTION public.fix_for");
  });

  it("no /* or */ in the plain file, so it can be copied into the comment safely", () => {
    expect(plain).not.toContain("/*");
    expect(plain).not.toContain("*/");
  });
});
