import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Static checks of the edge publish path (supabase-source) and the 0208 check file. No network, no database.
const root = join(__dirname, "..");
const edge = readFileSync(join(root, "supabase-source/functions/run-audit/index.ts"), "utf8");
const checks = readFileSync(join(root, "docs/0208_TIER2_BUCKETS_CHECK.sql"), "utf8");

function fnBody(src: string, head: string): string {
  const start = src.indexOf(head);
  expect(start, head).toBeGreaterThan(-1);
  const next = src.indexOf("\n}\n", start);
  return src.slice(start, next + 3);
}

describe("quiet republish action", () => {
  const republish = fnBody(edge, "export async function republish(");

  it("is dispatched only for action republish, and is synchronous", () => {
    expect(edge).toContain('body.action === "republish"\n        ? republish(');
    expect(edge).toContain('if (rt && body.action !== "publish" && body.action !== "republish") {');
  });

  it("requires a change note and an existing published report for the run", () => {
    expect(republish).toContain('throw new Error("VALIDATION_FAILED")');
    expect(republish).toContain('.not("published_at", "is", null)');
    expect(republish).toContain('.is("unpublished_at", null)');
  });

  it("builds without notify: crm-sync and send-email only run when notify is true", () => {
    expect(republish).toContain("{ notify: false }");
    expect(edge).toContain("if (options.notify) await Promise.all([callFunction(\"crm-sync\", {}), callFunction(\"send-email\", {})]);");
    expect(edge.match(/callFunction\("crm-sync"/g)?.length).toBe(1);
  });

  it("writes a distinct audit action for a quiet republish", () => {
    expect(edge).toContain('action: !options.notify ? "republish_report"');
  });

  it("a failed republish does not mark the run failed", () => {
    expect(edge).toContain('if (body.action !== "republish") await db.from("audit_runs").update({ status: "failed" })');
  });
});

describe("edge summaryFor carries the denial figures", () => {
  it("passes the saved denied claims and per-payer overview rows to the narrative", () => {
    const summary = fnBody(edge, "export function summaryFor(");
    expect(summary).toContain("denied_claims: p.data_reviewed?.denied_claims ?? null");
    expect(summary).toContain("(p.overview_v1?.by_payer ?? []).map(");
  });
});

describe("0208 check file", () => {
  it("gives a count per bucket for run ca156e39", () => {
    expect(checks).toContain("-- 3. COUNT PER BUCKET for run ca156e39");
    expect(checks).toContain("GROUP BY 1 ORDER BY 1;");
    expect(checks).toContain("coalesce(fi.evidence->>'bucket', '(no bucket)')");
  });
});
