import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Static checks for docs/0207_* (run file, not applied by the agent). They never connect to a database.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

const plain = read("docs/0207_billing_lock_order.sql");
const run = read("docs/0207_BILLING_LOCK_ORDER_RUN.sql");
const plain0206 = read("docs/0206_billing_past_due_fix.sql");
const plain0205 = read("docs/0205_billing.sql");

// The function text from its CREATE line through the first "END $$;" line.
function fnText(src: string, head: string): string {
  const start = src.indexOf(head);
  expect(start, head).toBeGreaterThan(-1);
  const end = src.indexOf("\nEND $$;", start);
  expect(end, head).toBeGreaterThan(-1);
  return src.slice(start, end + "\nEND $$;".length);
}

const APPLY = "CREATE OR REPLACE FUNCTION public.billing_apply_event(";
const GRACE = "CREATE OR REPLACE FUNCTION public.billing_enforce_grace(";
const apply0207 = fnText(plain, APPLY);
const grace0207 = fnText(plain, GRACE);
const apply0206 = fnText(plain0206, APPLY);
const grace0205 = fnText(plain0205, "CREATE FUNCTION public.billing_enforce_grace(");

const LOCK_NEW =
  "  IF v_org IS NOT NULL THEN PERFORM 1 FROM public.organizations WHERE id = v_org FOR NO KEY UPDATE; END IF;\n";
const LOCK_OLD = "  PERFORM 1 FROM public.organizations WHERE id = v_org FOR UPDATE;\n";
const ORG_CHECK = "  v_org := nullif(e ->> 'org_id', '')::uuid;\n  IF v_org IS NULL OR NOT EXISTS";
const FIRST_EVENT_INSERT =
  "INSERT INTO public.billing_events (stripe_event_id, type, org_id, amount_cents)";

// The exact live bodies: the text between the dollar-quote markers, as pg_proc.prosrc stores it.
function bodyText(fn: string): string {
  return fn.slice(fn.indexOf("$$") + 2, fn.lastIndexOf("$$"));
}
const md5 = (text: string) => createHash("md5").update(text, "utf8").digest("hex");

describe("0207 files", () => {
  it("the run file header records APPLIED (journal 208), like 0205 and 0206", () => {
    expect(run.split("\n")[0]).toBe(
      "-- APPLIED (journal 208). Run forward only; undo is inert inside the final block comment.",
    );
  });

  it("plain file and run file are LF and ASCII only", () => {
    for (const text of [plain, run]) {
      expect(text.includes("\r")).toBe(false);
      expect([...text].every((c) => c.charCodeAt(0) < 128)).toBe(true);
    }
  });

  it("the journal guards are 207 rows, 1798288292601, and created_at 1798374692601", () => {
    expect(run).toContain("<> 207 OR (SELECT max(created_at)");
    expect(run).toContain("IS DISTINCT FROM 1798288292601");
    expect(run).toContain("VALUES ('");
    expect(run).toMatch(/, 1798374692601\);/);
  });

  it("the journal hash is the sha256 of the plain file", () => {
    const hash = createHash("sha256").update(plain, "utf8").digest("hex");
    expect(run).toContain(`VALUES ('${hash}', 1798374692601)`);
    expect(run).toContain(
      `DELETE FROM drizzle.__drizzle_migrations WHERE hash='${hash}' AND created_at=1798374692601`,
    );
  });

  it("the run file contains the plain file body verbatim", () => {
    expect(run).toContain(plain);
  });

  it("the preflight stops when the live bodies are not the 0206 and 0205 bodies", () => {
    expect(plain).toContain("is not the 0206 body");
    expect(plain).toContain("is not the 0205 body");
    expect(plain).toContain("0207 already applied");
  });

  it("the preflight compares the live bodies by md5 with the exact 0206 and 0205 bodies", () => {
    const applyMd5 = md5(bodyText(apply0206));
    const graceMd5 = md5(bodyText(grace0205));
    expect(plain).toContain(
      `md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.billing_apply_event(jsonb)'::regprocedure), E'\\r', '')) IS DISTINCT FROM '${applyMd5}'`,
    );
    expect(plain).toContain(
      `md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.billing_enforce_grace()'::regprocedure), E'\\r', '')) IS DISTINCT FROM '${graceMd5}'`,
    );
    // The md5 checks come after the "already applied" checks, so an applied 0207 reports that first.
    expect(plain.indexOf("exact 0206 body")).toBeGreaterThan(
      plain.indexOf("0207 already applied (grace)"),
    );
  });
});

describe("billing_apply_event lock order", () => {
  it("takes the org lock only when v_org is not null, before the first billing_events insert", () => {
    expect(apply0207).toContain(LOCK_NEW.trimEnd());
    const lockAt = apply0207.indexOf(LOCK_NEW);
    const insertAt = apply0207.indexOf(FIRST_EVENT_INSERT);
    expect(lockAt).toBeGreaterThan(-1);
    expect(insertAt).toBeGreaterThan(lockAt);
  });

  it("no longer takes a plain FOR UPDATE lock anywhere in the function", () => {
    expect(apply0207).not.toContain("FOR UPDATE");
    expect(apply0207).toContain("FOR NO KEY UPDATE");
  });

  it("differs from the 0206 body only by the lock move", () => {
    // Put the two edits back: the org check line gets no lock, and the late FOR UPDATE returns after the duplicate check.
    const restored = apply0207
      .replace(
        "  v_org := nullif(e ->> 'org_id', '')::uuid;\n" +
          LOCK_NEW +
          "  IF v_org IS NULL OR NOT EXISTS",
        ORG_CHECK,
      )
      .replace(
        "  IF v_ins = 0 THEN RETURN jsonb_build_object('outcome', 'duplicate'); END IF;\n",
        "  IF v_ins = 0 THEN RETURN jsonb_build_object('outcome', 'duplicate'); END IF;\n" +
          LOCK_OLD,
      );
    expect(restored).toBe(apply0206);
  });
});

describe("billing_enforce_grace lock order", () => {
  it("locks each target org in id order before any audit write", () => {
    expect(grace0207).toContain("ORDER BY org_id LOOP");
    const lockAt = grace0207.indexOf("FOR NO KEY UPDATE");
    const auditAt = grace0207.indexOf("INSERT INTO public.audit_log");
    expect(lockAt).toBeGreaterThan(-1);
    expect(auditAt).toBeGreaterThan(lockAt);
    expect(grace0207.indexOf("FOREACH v_org IN ARRAY v_orgs LOOP")).toBeGreaterThan(
      grace0207.indexOf("END LOOP;"),
    );
  });

  it("audits and counts only the orgs whose UPDATE changed a row", () => {
    const update = grace0207.indexOf("UPDATE public.org_subscriptions SET access_ended_at");
    const diag = grace0207.indexOf("GET DIAGNOSTICS v_row = ROW_COUNT;");
    const guard = grace0207.indexOf("IF v_row > 0 THEN");
    const sync = grace0207.indexOf("PERFORM public.billing_sync_org_plan(v_org);");
    const audit = grace0207.indexOf("'billing_access_ended'");
    const count = grace0207.indexOf("v_n := v_n + 1;");
    const close = grace0207.indexOf("END IF;", guard);
    expect(update).toBeGreaterThan(-1);
    expect(diag).toBeGreaterThan(update);
    expect(guard).toBeGreaterThan(diag);
    for (const at of [sync, audit, count]) {
      expect(at).toBeGreaterThan(guard);
      expect(at).toBeLessThan(close);
    }
  });

  it("keeps the same eligibility rule and return value as the 0205 body", () => {
    for (const piece of [
      "status = 'past_due' AND access_ended_at IS NULL AND past_due_since IS NOT NULL AND past_due_since < now() - make_interval(days => v_days)",
      "v_days := coalesce((SELECT (value #>> '{}')::integer FROM public.engine_settings WHERE key = 'billing.past_due_grace_days'), 7);",
      "RETURN v_n;",
      "'billing_access_ended'",
    ]) {
      expect(grace0205).toContain(piece);
      expect(grace0207).toContain(piece);
    }
  });
});

describe("UNDO", () => {
  it("restores the 0206 apply body and the 0205 grace body byte for byte", () => {
    const undo = run.slice(run.indexOf("/* UNDO"));
    expect(undo).toContain(apply0206);
    expect(undo).toContain(
      grace0205.replace(
        "CREATE FUNCTION public.billing_enforce_grace(",
        "CREATE OR REPLACE FUNCTION public.billing_enforce_grace(",
      ),
    );
  });

  it("is guarded by the 0207 hash and 208 journal rows", () => {
    const hash = createHash("sha256").update(plain, "utf8").digest("hex");
    const undo = run.slice(run.indexOf("/* UNDO"));
    expect(undo).toContain(
      `IS DISTINCT FROM '${hash}' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 208`,
    );
  });
});

describe("statement safety", () => {
  it("every UPDATE and DELETE in the run file has a WHERE clause", () => {
    const statements = run.split(/;\s*\n/).filter((s) => /^\s*(UPDATE|DELETE)\b/m.test(s));
    expect(statements.length).toBeGreaterThan(0);
    for (const s of statements) expect(s, s.slice(0, 80)).toMatch(/\bWHERE\b/);
  });
});
