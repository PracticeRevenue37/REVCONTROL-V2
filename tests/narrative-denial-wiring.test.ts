import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Static checks of the app copy (src/backend/fns), which production runs. No network, no database.
const root = join(__dirname, "..");
const runAudit = readFileSync(join(root, "src/backend/fns/run-audit.server.ts"), "utf8");
const auditAction = readFileSync(join(root, "src/backend/fns/audit-action.server.ts"), "utf8");

function fnBody(src: string, head: string): string {
  const start = src.indexOf(head);
  expect(start, head).toBeGreaterThan(-1);
  const next = src.indexOf("\n}\n", start);
  return src.slice(start, next + 3);
}

describe("quiet republish in the app copy", () => {
  const republish = fnBody(runAudit, "export async function republish(");

  it("builds with notify false and never calls crm-sync, send-email or monitoring tasks", () => {
    expect(republish).toContain("{ notify: false }");
    expect(republish).not.toContain("callFunction(");
    expect(republish).not.toContain("publishMonitoringFollowUps");
  });

  it("requires a change note of at least three characters and an existing published version", () => {
    expect(republish).toContain("note.length < 3");
    expect(republish).toContain('throw new Error("NOT_FOUND")');
    expect(republish).toContain('.not("published_at", "is", null)');
  });

  it("the save path notifies only when asked and logs republish_report for a quiet build", () => {
    const build = fnBody(runAudit, "async function buildAndSave(");
    expect(build).toContain('!options.notify ? "republish_report"');
    expect(build).toContain("if (options.notify) await Promise.all([callFunction");
    expect(build).toContain("if (!hold && options.notify)");
  });
});

describe("denial counts are read before narration", () => {
  const counts = fnBody(runAudit, "export async function denialClaimCounts(");
  const narrate = fnBody(runAudit, "export async function narrate(");
  const readCounts = fnBody(runAudit, "async function readDenialCounts(");

  it("reads one SQL aggregate by RPC (report_denial_counts_0211), not paged claim or line reads", () => {
    expect(counts).toContain('db.rpc("report_denial_counts_0211", { p_run_id: runId })');
    expect(counts).not.toContain('.from("denials")');
    expect(counts).not.toContain(".in(");
    expect(counts).not.toContain(".range(");
  });

  it("a failed or malformed read throws a fixed code, never the database error text", () => {
    expect(counts).toContain('throw new DenialCountError("DENIAL_COUNTS_RPC_FAILED")');
    expect(counts).toContain('throw new DenialCountError("DENIAL_COUNTS_INVALID")');
    expect(counts).not.toContain("error.message");
  });

  it("a failure is recorded as a fixed-code ops row (ops:denial_counts:failed:<code>)", () => {
    expect(readCounts).toContain(
      'await recordOp("denial_counts", code === undefined, code, runId, BUILD_ID);',
    );
    expect(readCounts).toContain("e instanceof DenialCountError ? e.code");
    expect(readCounts).toContain('code = "DENIAL_COUNTS_NULL"');
  });

  it("every outcome writes one row: ok, RPC failure, invalid, or no result", () => {
    expect(readCounts.match(/recordOp\("denial_counts"/g)?.length).toBe(1);
    expect(readCounts).toContain("counts = await denialClaimCounts(db, runId);");
  });

  it("narrate reads the counts before building the summary, and passes them in", () => {
    expect(narrate).toContain("readDenialCounts(db, runId)");
    expect(narrate.indexOf("readDenialCounts(db, runId)")).toBeLessThan(
      narrate.indexOf("summaryFor(payload, counts)"),
    );
  });

  it("every stored narrative carries the code version, and a queued publish reuses only the same version", () => {
    expect(narrate).toContain("code: NARRATIVE_CODE,");
    expect(narrate.match(/code: NARRATIVE_CODE/g)?.length).toBe(2);
    const queued = fnBody(runAudit, "export async function publishQueued(");
    expect(queued).toContain("narrative?.code === NARRATIVE_CODE");
  });

  it("the AI output gets the server-written availability sentence after validation", () => {
    expect(narrate).toContain(
      "paragraphs: runId ? [...ai.paragraphs, denialAvailabilitySentence(summary)] : ai.paragraphs,",
    );
  });
});

describe("handler dispatch", () => {
  const handler = fnBody(runAudit, "export async function handler(");

  it("accepts only run, publish and republish, and refuses any other action before any work", () => {
    expect(handler).toContain('const action = body.action ?? "run";');
    expect(handler).toContain('["run", "publish", "republish"].includes(action)');
    expect(handler).toContain('return json(safeBody("VALIDATION_FAILED"), 400);');
    const refuse = handler.indexOf('["run", "publish", "republish"]');
    const work = handler.indexOf("const work =");
    expect(refuse).toBeGreaterThan(-1);
    expect(refuse).toBeLessThan(work);
  });

  it("an unknown action can never fall through to runAudit", () => {
    expect(handler).toMatch(/action === "republish"\s*\?\s*republish\(/);
    expect(handler).toMatch(/:\s*runAudit\(db, body\.run_id\)/);
  });

  it("a failed republish does not mark the run failed", () => {
    expect(handler).toContain('if (action !== "republish") await db');
  });
});

describe("narrative post-check in the app copy", () => {
  const narrate = fnBody(runAudit, "export async function narrate(");

  it("fails an attempt that omits denial data, and records the fixed reason", () => {
    expect(narrate).toContain("denialStatementOmitted(text, summary)");
    expect(narrate).toContain('"denial_data_omitted"');
    expect(narrate).toContain("const ok = check.ok && ai.pinned && !omitted;");
  });

  it("falls back to the template after the retry instead of publishing the omission", () => {
    expect(narrate).toContain("...templateNarrative(summary)");
    expect(narrate).toContain('source: "template"');
  });
});

describe("audit-action forwards republish", () => {
  it("sends action republish to run-audit for an admin republish, and keeps publish for tier2_publish", () => {
    expect(auditAction).toContain('action: action === "republish" ? "republish" : "publish",');
  });
});

describe("supabase-source functions are marked not deployed", () => {
  const readme = readFileSync(join(root, "supabase-source/functions/README.md"), "utf8");

  it("the README says NOT DEPLOYED and names the four functions and the project", () => {
    expect(readme).toContain("NOT DEPLOYED");
    for (const name of [
      "audit-action",
      "run-audit",
      "crm-sync",
      "send-email",
      "nqybanhbkwngworihnfb",
    ]) {
      expect(readme).toContain(name);
    }
  });
});
