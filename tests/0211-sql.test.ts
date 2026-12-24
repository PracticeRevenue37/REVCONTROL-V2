import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Static checks for docs/0211_* (run file, not applied by the agent). They never connect to a database.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const sha256 = (s: string) => createHash("sha256").update(Buffer.from(s, "utf8")).digest("hex");
const md5 = (s: string) => createHash("md5").update(Buffer.from(s, "utf8")).digest("hex");

const plain = read("docs/0211_denial_counts_rpc.sql");
const run = read("docs/0211_DENIAL_COUNTS_RPC_RUN.sql");
const plain0210 = read("docs/0210_overview_v1_republish.sql");

const FN = "public.report_denial_counts_0211(uuid)";

function bodyOf(text: string, head: string): string {
  const s = text.indexOf(head);
  expect(s).toBeGreaterThan(-1);
  const a = text.indexOf("AS $function$", s) + "AS $function$".length;
  return text.slice(a, text.indexOf("$function$", a));
}

describe("0211 run file: journal and apply guard", () => {
  it("is APPLIED (journal 212) and runs forward only", () => {
    expect(run.split("\n")[0]).toBe(
      "-- APPLIED (journal 212). Run forward only; undo is inert inside the final block comment.",
    );
  });

  it("guards on 211 journal rows and the 0210 max created_at", () => {
    expect(run).toContain(
      "<> 211 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798633892601",
    );
    expect(run).toContain("STOP: apply 0210 first (211 journal rows)");
  });

  it("inserts the sha256 of the plain file with created_at 1798720292601", () => {
    expect(run).toContain(
      `INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('${sha256(plain)}', 1798720292601);`,
    );
  });

  it("embeds the plain file byte for byte", () => {
    expect(run).toContain(plain);
  });

  it("uses LF endings and has no nested comment markers in the plain file", () => {
    expect(plain).not.toContain("\r");
    expect(run).not.toContain("\r");
    expect(plain).not.toContain("*/");
    expect(plain).not.toContain("/*");
  });

  it("has one closing block comment, at the end, which holds the UNDO", () => {
    expect(run.split("*/").length - 1).toBe(1);
    expect(run.trimEnd().endsWith("*/")).toBe(true);
  });
});

describe("0211 preflight pins the 0210 bodies that define the count rule", () => {
  it("pins report_input_snapshot_0187 to the md5 of the 0210 body", () => {
    expect(plain).toContain(
      `'${md5(bodyOf(plain0210, "CREATE OR REPLACE FUNCTION public.report_input_snapshot_0187()"))}'`,
    );
  });

  it("pins report_overview_claims_0189 to the md5 of the 0210 body", () => {
    expect(plain).toContain(
      `'${md5(bodyOf(plain0210, "CREATE OR REPLACE FUNCTION public.report_overview_claims_0189()"))}'`,
    );
  });

  it("stops when the function already exists", () => {
    expect(plain).toContain(
      "to_regprocedure('public.report_denial_counts_0211(uuid)') IS NOT NULL",
    );
  });
});

describe("0211 function: the same rule as data_reviewed, read only", () => {
  const body = bodyOf(
    plain,
    "CREATE OR REPLACE FUNCTION public.report_denial_counts_0211(p_run_id uuid)",
  );

  it("is STABLE, SECURITY INVOKER, with a fixed search_path", () => {
    expect(plain).toContain("STABLE");
    expect(plain).toContain("SECURITY INVOKER");
    expect(plain).toContain("SET search_path = public, pg_temp");
    expect(plain).not.toContain("SECURITY DEFINER");
  });

  it("counts period claims of the run's organization by dos between period_start and period_end", () => {
    expect(body).toContain("c.org_id = r.org_id AND c.dos BETWEEN r.period_start AND r.period_end");
  });

  it("denies a line only with a denial row in the same organization, and a claim when any line is denied", () => {
    expect(body).toContain("d.claim_line_id = cl.id AND d.org_id = r.org_id");
    expect(body).toContain("count(*) FILTER (WHERE denied > 0)");
  });

  it("fully denied: every line denied; partially denied: some but not all", () => {
    expect(body).toContain("count(*) FILTER (WHERE denied > 0 AND denied = lines)");
    expect(body).toContain("count(*) FILTER (WHERE denied > 0 AND denied < lines)");
  });

  it("returns NULL for a run without a period and writes nothing", () => {
    expect(body).toContain(
      "IF r.id IS NULL OR r.period_start IS NULL OR r.period_end IS NULL THEN",
    );
    expect(body).toContain("RETURN NULL;");
    expect(body).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/);
  });
});

describe("0211 grants", () => {
  it("revokes from PUBLIC, anon and authenticated and grants only service_role", () => {
    expect(plain).toContain(
      "REVOKE ALL ON FUNCTION public.report_denial_counts_0211(uuid) FROM PUBLIC, anon, authenticated;",
    );
    expect(plain).toContain(
      "GRANT EXECUTE ON FUNCTION public.report_denial_counts_0211(uuid) TO service_role;",
    );
  });

  it("post-check expects anon and authenticated false, service_role true, and no PUBLIC execute", () => {
    expect(plain).toContain("('anon', false), ('authenticated', false), ('service_role', true)");
    expect(plain).toContain("a.grantee = 0 AND a.privilege_type = 'EXECUTE'");
  });
});

describe("0211 undo", () => {
  const undo = run.slice(run.indexOf("/* UNDO"));
  const fnBody = bodyOf(plain, "CREATE OR REPLACE FUNCTION public.report_denial_counts_0211(");

  it("is guarded on 212 journal rows, the 0211 created_at and the 0211 body", () => {
    expect(undo).toContain(
      "<> 212 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798720292601",
    );
    expect(undo).toContain(
      `IS DISTINCT FROM '${md5(fnBody)}' THEN RAISE EXCEPTION 'STOP: report_denial_counts_0211 is not the 0211 body'`,
    );
  });

  it("drops only the new function and removes only its own journal row", () => {
    expect(undo).toContain("DROP FUNCTION public.report_denial_counts_0211(uuid);");
    expect(undo).toContain(
      `DELETE FROM drizzle.__drizzle_migrations WHERE hash = '${sha256(plain)}' AND created_at = 1798720292601;`,
    );
  });
});
