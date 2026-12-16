import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const plain = readFileSync("docs/0202_trends_backfill.sql", "utf8");
const run = readFileSync("docs/0202_TRENDS_BACKFILL_RUN.sql", "utf8");
const forward = run.slice(0, run.indexOf("/* UNDO"));
const undo = run.slice(run.indexOf("/* UNDO"));
const hash = createHash("sha256").update(readFileSync("docs/0202_trends_backfill.sql")).digest("hex");

// Statements that start with UPDATE or DELETE (ON CONFLICT ... DO UPDATE is not a statement start).
function leadingWriteStatements(text: string): string[] {
  const clean = text.replace(/--[^\n]*/g, "").replace(/'[^']*'/g, "''");
  return [...clean.matchAll(/(?:^|;)\s*((?:UPDATE|DELETE\s+FROM)\s+[a-z_.]+)/gim)].map((m) => {
    const start = m.index! + m[0].indexOf(m[1]);
    return clean.slice(start, clean.indexOf(";", start));
  });
}

describe("0202 trends backfill run file", () => {
  it("uses the 0201 run format with a 202-row guard and the 1797856292601 anchor", () => {
    expect(run.startsWith("-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.\nBEGIN;")).toBe(true);
    expect(forward).toMatch(/count\(\*\) FROM drizzle\.__drizzle_migrations\) <> 202 OR \(SELECT max\(created_at\) FROM drizzle\.__drizzle_migrations\) IS DISTINCT FROM 1797856292601/);
    expect(forward).toContain(plain);
    expect(forward).toMatch(/COMMIT;\nSELECT count\(\*\) AS journal_rows/);
  });
  it("journals the plain file's sha256 at 1797942692601 and guards the undo at 203 rows", () => {
    expect(forward).toContain(`VALUES ('${hash}', 1797942692601)`);
    expect(undo).toContain(`IS DISTINCT FROM '${hash}' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 203`);
    expect(undo).toContain(`hash='${hash}' AND created_at=1797942692601`);
    expect(undo.trimEnd().endsWith("*/")).toBe(true);
    expect((run.match(/\*\//g) ?? []).length).toBe(1);
  });
  it("never names the sandbox_exec role", () => {
    expect(run).not.toMatch(/sandbox_exec/);
    expect(plain).not.toMatch(/sandbox_exec/);
  });
});

describe("0202 preflight and schema", () => {
  it("refuses to run when the monitoring base, the new columns or the policies differ", () => {
    expect(plain).toContain("STOP: monthly_metrics source columns already exist");
    expect(plain).toContain("position('delete from monthly_metrics where org_id = p_org and month = m0;' IN pg_get_functiondef(oid))");
    expect(plain).toContain("policyname = 'Metrics readable by staff now, practice after publish'");
    expect(plain).toContain("policyname = 'Alerts readable by staff now, practice after publish'");
  });
  it("adds source and source_run_id with a CHECK and keeps existing rows as monitoring", () => {
    expect(plain).toMatch(/ADD COLUMN source text NOT NULL DEFAULT 'monitoring' CHECK \(source IN \('monitoring', 'audit_backfill'\)\)/);
    expect(plain).toMatch(/ADD COLUMN source_run_id uuid REFERENCES public\.audit_runs\(id\) ON DELETE CASCADE/);
  });
});

describe("0202 backfill function", () => {
  const fn = plain.slice(plain.indexOf("CREATE FUNCTION public.monitoring_backfill_from_audit"), plain.indexOf("REVOKE EXECUTE ON FUNCTION public.monitoring_backfill_from_audit"));

  it("only backfills a published Tier 1 audit that is not a monitoring run", () => {
    expect(fn).toContain("r.tier <> 1 or r.monitoring_month is not null");
    expect(fn).toContain("if not public.audit_run_published(p_run) then return 0; end if;");
  });
  it("replaces only its own backfill rows, and never overwrites a monitoring row", () => {
    expect(fn).toContain("delete from monthly_metrics where source = 'audit_backfill' and source_run_id = p_run;");
    expect((fn.match(/where monthly_metrics\.source = 'audit_backfill';/g) ?? []).length).toBe(4);
    expect(fn).not.toMatch(/delete from monthly_metrics where org_id/);
  });
  it("derives only the metrics the brief allows, with days in A/R limited to the snapshot month", () => {
    expect(fn).toContain("'denial_rate'");
    expect(fn).toContain("'net_collection_rate'");
    expect(fn).toContain("'underpayment_usd'");
    expect(fn).toContain("v_snap_m0 := date_trunc('month', v_snap)::date;");
    expect(fn).not.toMatch(/'charges'|'payments'/);
  });
  it("reads underpayments from the saved engine line detail and checks the engine finished", () => {
    expect(fn).toContain("f.engine = 'underpayment'");
    expect(fn).toContain("jsonb_to_recordset(coalesce(f.evidence->'line_detail'");
    expect(fn).toContain("j.engine = 'underpayment' and j.status = 'done'");
  });
  it("runs alert rules only for the newest backfilled month and only when no monitoring rows exist there", () => {
    expect(fn).toContain("perform public.monitoring_detect(r.org_id, v_last);");
    expect(fn).toContain("and source = 'monitoring') then");
  });
});

describe("0202 monitoring recompute change", () => {
  it("deletes only monitoring rows and lets a real monitoring value replace a backfilled one", () => {
    expect(plain).toContain("delete from monthly_metrics where org_id = p_org and month = m0 and source = 'monitoring';");
    const compute = plain.slice(plain.indexOf("CREATE OR REPLACE FUNCTION public.monitoring_compute_metrics"), plain.indexOf("-- 3. Visibility helpers"));
    expect(compute).not.toMatch(/delete from monthly_metrics where org_id = p_org and month = m0;/);
    expect((plain.match(/source = 'monitoring', source_run_id = null;/g) ?? []).length).toBe(4);
  });
  it("keeps the grants: CREATE OR REPLACE, with no new revoke or grant for this function", () => {
    expect(plain).toContain("CREATE OR REPLACE FUNCTION public.monitoring_compute_metrics(p_org uuid, p_month date) RETURNS int");
    expect(plain).not.toMatch(/REVOKE[^;]*monitoring_compute_metrics/);
    expect(plain).not.toMatch(/GRANT[^;]*monitoring_compute_metrics/);
  });
});

describe("0202 privileges", () => {
  it("revokes helper functions from PUBLIC and anon only", () => {
    expect(plain).toContain("REVOKE EXECUTE ON FUNCTION public.audit_run_published(uuid) FROM PUBLIC, anon;");
    expect(plain).toContain("REVOKE EXECUTE ON FUNCTION public.monitoring_backfill_visible(uuid, date) FROM PUBLIC, anon;");
    expect(plain).toContain("GRANT EXECUTE ON FUNCTION public.audit_run_published(uuid) TO authenticated, service_role;");
  });
  it("keeps the backfill writer off authenticated: it is a definer that accepts any run id", () => {
    expect(plain).toContain("REVOKE EXECUTE ON FUNCTION public.monitoring_backfill_from_audit(uuid) FROM PUBLIC, anon, authenticated;");
  });
});

describe("0202 trigger and practice visibility", () => {
  it("fires on publish of a report, cannot block publishing, and sends nothing outbound", () => {
    expect(plain).toContain("CREATE TRIGGER reports_trends_backfill AFTER INSERT OR UPDATE OF published_at ON public.reports");
    expect(plain).toContain("EXCEPTION WHEN OTHERS THEN\n    RAISE WARNING 'trends backfill skipped for an audit report';");
    const code = plain.replace(/--[^\n]*/g, "");
    expect(code).not.toMatch(/queue_email|send_email|crm|zoho|hubspot/i);
  });
  it("keeps the staff branch and gates backfilled rows on their own audit's publication", () => {
    expect(plain).toContain("(public.can_manage_actions(org_id) AND NOT public.is_practice_user(org_id))");
    expect(plain).toContain("OR (source = 'audit_backfill' AND public.audit_run_published(source_run_id))");
    expect(plain).toContain("OR public.monitoring_backfill_visible(org_id, month)");
  });
  it("hides a month's backfilled alerts once monitoring rows exist for that month", () => {
    expect(plain).toMatch(/mm\.source = 'monitoring'\)/);
  });
});

describe("0202 one-time backfill", () => {
  it("backfills already-published Tier 1 audits, oldest first, and lets errors stop the run", () => {
    expect(plain).toContain("WHERE ar.tier = 1 AND ar.monitoring_month IS NULL");
    expect(plain).toContain("ORDER BY ar.created_at, ar.id");
    expect(plain).toContain("PERFORM public.monitoring_backfill_from_audit(rr.id);");
    expect(plain).not.toMatch(/WHEN OTHERS THEN\s*\n\s*NULL/);
  });
});

describe("0202 WHERE clauses", () => {
  it("every UPDATE and DELETE statement in the plain file and the undo has a WHERE clause", () => {
    for (const text of [plain, undo]) {
      const stmts = leadingWriteStatements(text);
      expect(stmts.length).toBeGreaterThan(0);
      for (const st of stmts) expect(/\bWHERE\b/i.test(st), st.slice(0, 90)).toBe(true);
    }
  });
});
