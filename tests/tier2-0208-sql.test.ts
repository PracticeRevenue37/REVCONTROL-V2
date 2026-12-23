import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Static checks for docs/0208_* (run file, not applied by the agent). They never connect to a database.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const plain = read("docs/0208_tier2_buckets.sql");
const run = read("docs/0208_TIER2_BUCKETS_RUN.sql");
const RUN_ID = "ca156e39-0521-4008-a27a-b92f8334924d";

const NEW_FUNCTIONS = [
  "tier2_cpt_family(text)",
  "fix_for(text, text, text)",
  "tier2_price(uuid, uuid, text, text, text)",
  "tier2_classify(text, uuid, uuid, text, text, text, text, numeric, numeric, numeric, boolean)",
  "tier2_score_run(uuid)",
];
const EXISTING_FUNCTIONS = [
  "create_chart_findings(uuid,uuid)",
  "qa_decide(uuid,text,jsonb,text)",
  "score_tier2(uuid)",
  "tier2_payload(uuid)",
  "fix_for(text,text)",
];

describe("0208 run file: journal and apply guard", () => {
  it("is marked UNAPPLIED and runs forward only", () => {
    expect(run.split("\n")[0]).toBe(
      "-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.",
    );
  });

  it("guards on 208 journal rows and the 0207 max created_at", () => {
    expect(run).toContain(
      "<> 208 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798374692601",
    );
  });

  it("inserts the sha256 of the plain file with created_at 1798461092601", () => {
    const h = createHash("sha256").update(Buffer.from(plain, "utf8")).digest("hex");
    expect(run).toContain(
      `INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('${h}', 1798461092601);`,
    );
  });

  it("embeds the plain file byte for byte", () => {
    expect(run).toContain(plain);
  });

  it("is LF and ASCII only", () => {
    for (const text of [plain, run]) {
      expect(text.includes("\r")).toBe(false);
      expect([...text].every((ch) => ch.charCodeAt(0) < 128)).toBe(true);
    }
  });
});

describe("0208 grants", () => {
  it("never revokes or grants on the existing functions", () => {
    for (const fn of EXISTING_FUNCTIONS) {
      const name = fn.slice(0, fn.indexOf("("));
      const bad = plain
        .split("\n")
        .filter((l) => /^(REVOKE|GRANT)\b/.test(l) && l.includes(`public.${name}(`));
      // only the new fix_for(text, text, text) overload may be named in a REVOKE/GRANT
      const allowed = bad.filter((l) => l.includes("fix_for(text, text, text)"));
      expect(bad.length - allowed.length, fn).toBe(0);
    }
  });

  it("revokes PUBLIC, anon and authenticated and grants service_role on every new function", () => {
    for (const fn of NEW_FUNCTIONS) {
      expect(plain, fn).toContain(
        `REVOKE ALL ON FUNCTION public.${fn} FROM PUBLIC, anon, authenticated;`,
      );
      expect(plain, fn).toContain(`GRANT EXECUTE ON FUNCTION public.${fn} TO service_role;`);
    }
  });

  it("keeps the backup table away from anon and authenticated", () => {
    expect(plain).toContain(
      "REVOKE ALL ON TABLE public.tier2_0208_backup FROM PUBLIC, anon, authenticated;",
    );
    expect(plain).toContain("GRANT ALL ON TABLE public.tier2_0208_backup TO service_role;");
    expect(plain).toContain("ALTER TABLE public.tier2_0208_backup ENABLE ROW LEVEL SECURITY;");
  });

  it("preflight STOPs on any grant that differs from the expected set, before changes", () => {
    const pre = plain.indexOf("DO $grants_pre$");
    expect(pre).toBeGreaterThan(-1);
    expect(pre).toBeLessThan(plain.indexOf("CREATE TABLE IF NOT EXISTS public.tier2_0208_backup"));
    expect(plain.slice(pre, pre + 1200)).toContain(
      "STOP: grants on % differ from the expected set",
    );
    for (const fn of EXISTING_FUNCTIONS) {
      expect(plain.slice(pre, plain.indexOf("END $grants_pre$"))).toContain(`('public.${fn}'`);
    }
  });

  it("post-check runs before COMMIT and covers the new functions and the backup table", () => {
    const post = plain.indexOf("DO $grants_post$");
    expect(post).toBeGreaterThan(plain.indexOf("UPDATE audit_runs SET totals"));
    const block = plain.slice(post, plain.indexOf("END $post_tables$;"));
    for (const fn of [...EXISTING_FUNCTIONS, ...NEW_FUNCTIONS]) {
      // the expected-set rows spell signatures without spaces
      expect(block, fn).toContain(`('public.${fn.replace(/ /g, "")}'`);
    }
    expect(block).toContain("STOP: tier2_0208_backup is readable or writable");
  });

  it("the expected service_role grant for existing functions is stated in the preflight", () => {
    expect(plain).toContain("('public.qa_decide(uuid,text,jsonb,text)', false, true, true)");
  });
});

describe("0208 modifier-only unsupported lines", () => {
  it("counts them as documentation gap, never as overcode", () => {
    expect(plain).toContain("'bucket', case when v_m51 then 'info' else 'documentation_gap' end,");
    expect(plain).not.toContain("else 'overcode_not_billable' end");
    expect(plain).toContain(
      "UPDATE findings SET direction = CASE WHEN v_m51 THEN 'info'::finding_direction ELSE 'compliance'::finding_direction END,",
    );
    expect(plain).toContain("CASE WHEN v_m51 THEN 'info' ELSE 'documentation_gap' END");
  });

  it("the modifier insert no longer writes overcode direction", () => {
    expect(plain).not.toMatch(/else 'overcode' end\)::finding_direction/);
  });
});

describe("0208 rules", () => {
  it("contains no absolute values in new or changed code", () => {
    expect(plain.replace(/tier2_price/g, "")).not.toContain("abs(");
  });

  it("keeps fee missing out of documentation gap and over/under", () => {
    expect(plain).toContain("RETURN jsonb_build_object('bucket', 'not_priced'");
    expect(plain).toMatch(/v_err := v_over \+ v_under \+ v_same \+ v_doc \+ v_nopr;/);
  });

  it("scores info rows out and keeps the status of the run", () => {
    expect(plain).toContain("where g.bucket <> 'info';");
    expect(plain).toContain(
      "update audit_runs set status = 'scoring', totals = coalesce(totals, '{}') || v_totals where id = p_run;",
    );
  });
});

describe("0208 recompute and undo", () => {
  it("is guarded to the test run waiting in QA", () => {
    expect(plain).toContain(`v_run uuid := '${RUN_ID}';`);
    expect(plain).toContain("r.tier = 2 AND r.status = 'complete' AND o.is_test");
  });

  it("backs up findings, scores and totals before the recompute", () => {
    const backup = plain.indexOf("INSERT INTO public.tier2_0208_backup");
    const recompute = plain.indexOf("FOR f IN");
    expect(backup).toBeGreaterThan(-1);
    expect(backup).toBeLessThan(recompute);
  });

  it("the undo block closes once, and restores from the backup before it drops the backup table", () => {
    const start = run.indexOf("/* UNDO:");
    const end = run.indexOf("*/", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBe(run.length - "*/\n".length);
    const undo = run.slice(start, end);
    const restore = undo.indexOf("FROM public.tier2_0208_backup");
    const drop = undo.indexOf("DROP TABLE IF EXISTS public.tier2_0208_backup");
    expect(restore).toBeGreaterThan(-1);
    expect(drop).toBeGreaterThan(restore);
  });

  it("the undo guard checks the latest hash, 209 rows and that a backup exists", () => {
    const undo = run.slice(run.indexOf("/* UNDO:"));
    expect(undo).toContain("<> 209");
    expect(undo).toContain(
      "NOT EXISTS (SELECT 1 FROM public.tier2_0208_backup WHERE kind = 'finding'",
    );
  });

  it("the undo restores the existing function bodies", () => {
    const undo = run.slice(run.indexOf("/* UNDO:"));
    // the 0010 source writes its functions in lowercase, so match case-insensitively
    const lower = undo.toLowerCase();
    expect(lower).toContain("create or replace function public.create_chart_findings(");
    expect(lower).toContain("create or replace function public.qa_decide(");
    expect(lower).toContain("create or replace function public.score_tier2(");
    expect(lower).toContain("create or replace function public.tier2_payload(");
  });
});

describe("0208 review fixes", () => {
  it("documentation gap is compliance (visible, counted), keeps its bucket", () => {
    expect(plain).toContain("'bucket', 'documentation_gap', 'direction', 'compliance'");
    expect(plain).toContain(
      "(case when v_m51 then 'info' else 'compliance' end)::finding_direction",
    );
    expect(plain).toContain("CASE WHEN v_m51 THEN 'info' ELSE 'documentation_gap' END");
  });

  it("paid 0 is a real amount: MPFS only when paid IS NULL", () => {
    expect(plain).toContain("IF p_paid IS NOT NULL THEN");
    expect(plain).toContain(
      "round(coalesce(v_line.paid, rate_for(e.org_id, c.payer_id, x->>'cpt', c.pos)), 2)",
    );
    expect(plain).toContain("round(coalesce(f.paid, (v_pr->>'billed_rate')::numeric, 0), 2)");
    expect(plain).not.toContain("nullif(v_line.paid, 0)");
    expect(plain).not.toContain("nullif(f.paid, 0)");
  });

  it("keeps the CPT-family fix text: create fills only empty rows; recompute sets E/M and procedure text", () => {
    expect(plain).toContain(
      "update findings set fix_recommendation = public.fix_for('chart_review', category) where sample_encounter_id = p_encounter and fix_recommendation is null;",
    );
    expect(plain).toContain(
      "fix_recommendation = public.fix_for('chart_review', f.category, coalesce(v_sup, v_billed)),",
    );
  });

  it("the not-billable check ignores modifier findings rejected in QA", () => {
    expect(plain).toMatch(/m\.category = 'modifier' AND m\.status <> 'qa_rejected'/);
  });

  it("top issues include documentation-gap rows", () => {
    expect(plain).toContain(
      "and (f.direction in ('overcode','undercode') or f.evidence->>'bucket' = 'documentation_gap')",
    );
  });

  it("the run file has no SELECT results; the checks are in their own read-only file", () => {
    const check = read("docs/0208_TIER2_BUCKETS_CHECK.sql");
    expect(plain).not.toContain("-- Before and after");
    expect(run).not.toContain("-- Before and after");
    expect(check).toContain("SELECT 'before' AS side");
    const statements = check
      .split("\n")
      .filter((l) =>
        /^\s*(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|GRANT|REVOKE|TRUNCATE)\b/i.test(l),
      );
    expect(statements).toEqual([]);
    expect(check.includes("\r")).toBe(false);
  });
});

describe("0208 modifier documentation gap label", () => {
  it("labels unsupported modifier rows and undo restores the detail text", () => {
    expect(plain).toContain("Documentation gap: at risk if audited.");
    const undo = run.slice(run.indexOf("/* UNDO:"));
    expect(undo).toContain("detail = b.row_data->>'detail'");
  });
});
