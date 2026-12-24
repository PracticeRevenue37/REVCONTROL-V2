import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Static checks for docs/0210_* (run file, not applied by the agent). They never connect to a database.
// Source of truth for the base bodies: the last migration file that defined each function (0195), not 0189.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const sha256 = (s: string) => createHash("sha256").update(Buffer.from(s, "utf8")).digest("hex");
const md5 = (s: string) => createHash("md5").update(Buffer.from(s, "utf8")).digest("hex");

const plain = read("docs/0210_overview_v1_republish.sql");
const run = read("docs/0210_OVERVIEW_V1_REPUBLISH_RUN.sql");
const src0195 = read("docs/0195_real_practice_features.sql").replace(/\r\n/g, "\n");

const END = "END $function$;";
function blockOf(text: string, head: string): string {
  expect(text.split(head).length - 1).toBe(1);
  const s = text.indexOf(head);
  return text.slice(s, text.indexOf(END, s) + END.length);
}
function bodyOf(block: string): string {
  const a = block.indexOf("AS $function$") + "AS $function$".length;
  return block.slice(a, block.indexOf("$function$", a));
}
const HEAD_A = "CREATE OR REPLACE FUNCTION public.report_input_snapshot_0187()";
const HEAD_B = "CREATE OR REPLACE FUNCTION public.report_overview_claims_0189()";
const A_old = blockOf(src0195, HEAD_A);
const B_old = blockOf(src0195, HEAD_B);
const newA = blockOf(plain, HEAD_A);
const newB = blockOf(plain, HEAD_B);

describe("0210 run file: journal and apply guard", () => {
  it("is marked APPLIED (journal 211) and runs forward only", () => {
    expect(run.split("\n")[0]).toBe(
      "-- APPLIED (journal 211). Run forward only; undo is inert inside the final block comment.",
    );
  });

  it("guards on 210 journal rows and the 0209 max created_at", () => {
    expect(run).toContain(
      "<> 210 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798547492601",
    );
    expect(run).toContain("STOP: apply 0209 first (210 journal rows)");
  });

  it("inserts the sha256 of the plain file with created_at 1798633892601", () => {
    expect(run).toContain(
      `INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('${sha256(plain)}', 1798633892601);`,
    );
  });

  it("embeds the plain file byte for byte", () => {
    expect(run).toContain(plain);
  });

  it("uses LF endings only", () => {
    expect(plain).not.toContain("\r");
    expect(run).not.toContain("\r");
  });

  it("has one closing block comment, at the end, which holds the UNDO", () => {
    expect(run.split("*/").length - 1).toBe(1);
    expect(run.trimEnd().endsWith("*/")).toBe(true);
    expect(run.indexOf("/* UNDO")).toBeGreaterThan(run.indexOf("\nCOMMIT;\n"));
  });

  it("the plain file has no comment markers that would end the UNDO comment early", () => {
    expect(plain).not.toContain("*/");
    expect(plain).not.toContain("/*");
  });
});

describe("0210 preflight pins the 0195 bodies (the last definitions in the repo)", () => {
  const pinned = (name: string) => {
    const m = plain.match(
      new RegExp(
        `md5\\(replace\\(\\(SELECT prosrc FROM pg_proc WHERE oid = 'public\\.${name}\\(\\)'::regprocedure\\), E'\\\\r', ''\\)\\) IS DISTINCT FROM '([0-9a-f]{32})'`,
      ),
    );
    expect(m).not.toBeNull();
    return m![1];
  };

  it("the report_input_snapshot_0187 md5 equals the md5 of the body in 0195", () => {
    expect(pinned("report_input_snapshot_0187")).toBe(md5(bodyOf(A_old)));
  });

  it("the report_overview_claims_0189 md5 equals the md5 of the body in 0195", () => {
    expect(pinned("report_overview_claims_0189")).toBe(md5(bodyOf(B_old)));
  });

  it("does not pin the 0189 bodies any more", () => {
    const src0189 = read(
      "drizzle/migrations/0189_overview_v1_snapshot_and_metric_claims.sql",
    ).replace(/\r\n/g, "\n");
    expect(plain).not.toContain(md5(bodyOf(blockOf(src0189, HEAD_A))));
    expect(plain).not.toContain(md5(bodyOf(blockOf(src0189, HEAD_B))));
  });

  it("the stop messages say 0195, not 0189", () => {
    expect(plain).toContain("is not the 0195 body");
  });

  it("checks that both triggers exist", () => {
    expect(plain).toContain("tgname = 'report_input_snapshot_0187'");
    expect(plain).toContain("tgname = 'report_overview_claims_0189'");
  });
});

describe("0210 changes exactly the two intended blocks of the 0195 bodies", () => {
  it("the republish branch no longer copies the previous overview_v1", () => {
    expect(newA).not.toContain("previous ? 'overview_v1'");
    expect(newA).not.toContain("previous->'overview_v1'");
  });

  it("the republish branch keeps the copied data_reviewed, no_payer_response and appendix_snapshot", () => {
    expect(newA).toContain("IF previous ? 'data_reviewed' THEN");
    expect(newA).toContain("IF previous ? 'no_payer_response' THEN");
    expect(newA).toContain("IF previous ? 'appendix_snapshot' THEN");
  });

  it("the republish branch recomputes overview_v1 under the same flag rule as a first version", () => {
    expect(newA).toContain(
      "v_overview := public._overview_v1_compute(NEW.run_id, NEW.payload, NULL, false);",
    );
    expect(newA).toContain(
      "AND (r.org_id = ANY(f.organization_allow_list) OR f.rollout_percent = 100)",
    );
  });

  it("the AFTER trigger computes each version's own membership and no longer copies a previous version", () => {
    expect(newB).toContain(
      "PERFORM public._overview_v1_compute(NEW.run_id, NEW.payload, NEW.id, true);",
    );
    expect(newB).not.toContain("INSERT INTO public.report_metric_claims");
    expect(newB).not.toContain("v_prev_report IS NOT NULL");
  });

  it("everything outside the two blocks is the 0195 text, byte for byte", () => {
    const aBody = bodyOf(A_old);
    const aStart = aBody.indexOf("    IF previous ? 'overview_v1'");
    const aEnd = aBody.indexOf("\n", aStart) + 1;
    expect(bodyOf(newA)).toContain(aBody.slice(0, aStart));
    expect(bodyOf(newA)).toContain(aBody.slice(aEnd));
    const bBody = bodyOf(B_old);
    const bStart = bBody.indexOf("  SELECT r.id INTO v_prev_report");
    const bEnd = bBody.lastIndexOf("\n  RETURN NEW;\nEND ") + 1;
    expect(bStart).toBeGreaterThan(0);
    expect(bodyOf(newB)).toContain(bBody.slice(0, bStart));
    expect(bodyOf(newB)).toContain(bBody.slice(bEnd));
  });

  it("adds no is_test restriction: the scope stays as 0195 left it", () => {
    expect(newA).not.toContain("is_test");
    expect(newB).not.toContain("is_test");
  });

  it("the header says the scope is every organization 0195 covers, not Test organizations only", () => {
    expect(plain).toContain("0195 removed the is_test restriction");
    expect(plain).not.toContain("Test organizations only");
  });
});

describe("0210 grants and checks", () => {
  it("pre and post grant checks cover the two triggers and the compute function", () => {
    expect(plain).toContain("DO $grants_pre$");
    expect(plain).toContain("DO $grants_post$");
    expect(plain).toContain("('public.report_input_snapshot_0187()', false, false, true)");
    expect(plain).toContain("('public.report_overview_claims_0189()', false, false, false)");
    expect(plain).toContain(
      "('public._overview_v1_compute(uuid,jsonb,uuid,boolean)', false, false, false)",
    );
  });

  it("no UPDATE or DELETE statement lacks a WHERE clause", () => {
    for (const text of [plain, run]) {
      const stmts = text
        .split(";")
        .map((s) => s.trim())
        .filter((s) => /^(UPDATE|DELETE)\s/i.test(s));
      for (const s of stmts) expect(s).toMatch(/\bwhere\b/i);
    }
  });
});

describe("0210 undo", () => {
  const undo = run.slice(run.indexOf("/* UNDO"));

  it("is guarded on 211 journal rows, the 0210 created_at and both 0210 bodies", () => {
    expect(undo).toContain(
      "<> 211 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798633892601",
    );
    expect(undo).toContain(
      `IS DISTINCT FROM '${md5(bodyOf(newA))}' THEN RAISE EXCEPTION 'STOP: report_input_snapshot_0187 is not the 0210 body'`,
    );
    expect(undo).toContain(
      `IS DISTINCT FROM '${md5(bodyOf(newB))}' THEN RAISE EXCEPTION 'STOP: report_overview_claims_0189 is not the 0210 body'`,
    );
  });

  it("restores both 0195 function bodies exactly", () => {
    expect(undo).toContain(A_old);
    expect(undo).toContain(B_old);
  });

  it("removes only its own journal row", () => {
    expect(undo).toContain(
      `DELETE FROM drizzle.__drizzle_migrations WHERE hash = '${sha256(plain)}' AND created_at = 1798633892601;`,
    );
  });
});
