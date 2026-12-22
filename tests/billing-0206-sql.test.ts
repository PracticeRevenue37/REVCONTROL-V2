import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Static checks for migration 0205 (header) and 0206 (past_due access fix). Nothing here connects to a database.
const read = (p: string) => readFileSync(p, "utf8");
const plain = read("docs/0206_billing_past_due_fix.sql");
const run = read("docs/0206_BILLING_PAST_DUE_FIX_RUN.sql");
const old205 = read("docs/0205_billing.sql");
const run205 = read("docs/0205_BILLING_RUN.sql");
const scenario = read("tests/sql/billing_past_due_grace.sql");

const OLD_LINE = "access_ended_at = CASE WHEN EXCLUDED.status IN ('canceled','unpaid','incomplete_expired') THEN coalesce(s.access_ended_at, EXCLUDED.access_ended_at) ELSE NULL END,";
const NEW_LINE = "access_ended_at = CASE WHEN EXCLUDED.status IN ('canceled','unpaid','incomplete_expired') THEN coalesce(s.access_ended_at, EXCLUDED.access_ended_at) WHEN EXCLUDED.status = 'past_due' THEN s.access_ended_at WHEN EXCLUDED.status IN ('active','trialing') THEN NULL ELSE s.access_ended_at END,";

// The billing_apply_event definition, with CREATE OR REPLACE normalised so 0205 and 0206 compare directly.
function fnText(t: string): string {
  const s = t.search(/CREATE (OR REPLACE )?FUNCTION public\.billing_apply_event\(/);
  expect(s).toBeGreaterThan(-1);
  const e = t.indexOf("END $$;", s) + "END $$;".length;
  return t.slice(s, e).replace(/^CREATE (OR REPLACE )?FUNCTION/, "CREATE FUNCTION");
}

const active = run.slice(0, run.indexOf("/* UNDO:"));
const undo = run.slice(run.indexOf("/* UNDO:"));
const hashLine = active.match(/INSERT INTO drizzle\.__drizzle_migrations\(hash,created_at\) VALUES \('([a-f0-9]{64})', (\d+)\);/);

describe("0205 run file header", () => {
  it("is marked APPLIED with the journal row count, and its plain file is unchanged", () => {
    expect(run205.split("\n")[0]).toBe("-- APPLIED (journal 206). Run forward only; undo is inert inside the final block comment.");
    expect(createHash("sha256").update(readFileSync("docs/0205_billing.sql")).digest("hex")).toBe(
      "ca4f84590b19e97495c9ca975b291111a9ccb13c811a31508c4532ea86fcd15b",
    );
  });
});

describe("0206 run-file format", () => {
  it("journal row hash is the sha256 of the plain file, created_at 1798288292601", () => {
    expect(hashLine).not.toBeNull();
    expect(hashLine?.[1]).toBe(createHash("sha256").update(readFileSync("docs/0206_billing_past_due_fix.sql")).digest("hex"));
    expect(hashLine?.[2]).toBe("1798288292601");
  });
  it("guards on 206 journal rows and max created_at 1798201892601 before anything runs", () => {
    expect(active).toContain("<> 206 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798201892601");
    expect(active.indexOf("END $journal$;")).toBeLessThan(active.indexOf("CREATE OR REPLACE FUNCTION"));
  });
  it("the run body is byte-for-byte the plain file", () => {
    const body = active.slice(active.indexOf("END $journal$;") + "END $journal$;".length, active.indexOf("\nINSERT INTO drizzle"));
    expect(body.trim()).toBe(plain.trim());
  });
  it("is LF only and ASCII only, with no CR characters in either file", () => {
    for (const t of [plain, run]) {
      expect(t).not.toContain("\r");
      expect(/[^\x00-\x7F]/.test(t)).toBe(false);
    }
  });
  it("is one transaction with a single COMMIT and a journal row-count check", () => {
    expect(active.match(/^BEGIN;$/gm)).toHaveLength(1);
    expect(active.match(/^COMMIT;$/gm)).toHaveLength(1);
    expect(active).toContain("SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;");
  });
});

describe("0206 function change", () => {
  it("replaces billing_apply_event in full with the same signature", () => {
    expect(plain).toContain("CREATE OR REPLACE FUNCTION public.billing_apply_event(p_event jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$");
  });
  it("differs from the 0205 body in exactly one expression: the access_ended_at CASE", () => {
    expect(fnText(plain).replace(NEW_LINE, OLD_LINE)).toBe(fnText(old205));
    expect(fnText(plain)).not.toBe(fnText(old205));
  });
  it("keeps access ended while past_due, and clears only on active or trialing", () => {
    expect(plain).toContain("WHEN EXCLUDED.status = 'past_due' THEN s.access_ended_at");
    expect(plain).toContain("WHEN EXCLUDED.status IN ('active','trialing') THEN NULL");
    expect(plain).toContain("ELSE s.access_ended_at END,");
  });
  it("leaves the invoice.paid branch as it was", () => {
    expect(fnText(plain)).toContain("SET status = CASE WHEN status = 'past_due' THEN 'active' ELSE status END");
    expect(fnText(plain)).toContain("access_ended_at = CASE WHEN status = 'past_due' THEN NULL ELSE access_ended_at END");
  });
});

describe("0206 preflight and UNDO", () => {
  it("stops when the function is missing, changed, already upgraded, or has different grants", () => {
    expect(plain).toContain("STOP: billing_apply_event(jsonb) missing");
    expect(plain).toContain("STOP: billing_apply_event body changed since 0205");
    expect(plain).toContain("STOP: 0206 already applied");
    expect(plain).toContain("STOP: billing_apply_event grants changed");
    expect(plain).toContain("has_function_privilege('anon', 'public.billing_apply_event(jsonb)', 'EXECUTE')");
    expect(plain).toContain("replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.billing_apply_event(jsonb)'::regprocedure), E'\\r', '')");
  });
  it("UNDO checks 207 journal rows and the 0206 hash, then restores the 0205 body exactly", () => {
    expect(undo).toContain("<> 207 THEN RAISE EXCEPTION 'STOP: 0206 must be the latest migration'");
    expect(undo).toContain("STOP: billing_apply_event is not the 0206 body");
    expect(undo).toContain("CREATE OR REPLACE FUNCTION public.billing_apply_event(");
    expect(fnText(undo)).toBe(fnText(old205));
  });
  it("UNDO deletes only its own journal row, with a WHERE, and ends the block comment", () => {
    expect(undo).toContain("DELETE FROM drizzle.__drizzle_migrations WHERE hash='" + hashLine?.[1] + "' AND created_at=1798288292601;");
    expect(undo.trimEnd().endsWith("*/")).toBe(true);
  });
  it("every UPDATE and DELETE in the active part has a WHERE", () => {
    // "FOR UPDATE" is a row lock, not a statement; every other UPDATE/DELETE must be filtered by WHERE.
    const statements = active.match(/(?<!FOR )\b(UPDATE|DELETE FROM)\b[\s\S]*?;/g) ?? [];
    expect(statements.length).toBeGreaterThan(0);
    for (const st of statements) expect(st).toMatch(/\bWHERE\b/);
  });
});

describe("0206 past_due scenario (tests/sql, run only on a disposable database)", () => {
  it("is rolled back, targets only a disposable database, and covers the grace-then-updated-then-paid path", () => {
    expect(scenario).toContain("revlens.disposable");
    expect(scenario.trimEnd().endsWith("ROLLBACK;")).toBe(true);
    expect(scenario).not.toMatch(/^COMMIT;$/m);
    expect(scenario).toContain("STEP4_ACCESS_RESET");
    expect(scenario).toContain("'customer.subscription.updated'");
    expect(scenario).toContain("'status','past_due'");
    expect(scenario).toContain("billing_enforce_grace()");
    expect(scenario).toContain("'invoice.paid'");
    expect(scenario).toContain("STEP6_PLAN");
  });
  it("uses only synthetic identifiers", () => {
    expect(scenario).toContain("Synthetic Past Due Practice (TEST)");
    expect(scenario).toMatch(/cus_synone/);
    expect(scenario).not.toMatch(/cus_(?!syn)[A-Za-z0-9]{8,}/);
  });
});
