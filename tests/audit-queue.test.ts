import { describe, expect, it, vi } from "vitest";
vi.stubEnv("AUDIT_WORKER_TEST", "1");
vi.stubEnv("RUN_AUDIT_TEST", "1");
import { runJob, workOnce } from "@/backend/fns/audit-worker.server";
import { publishQueued } from "@/backend/fns/run-audit.server";
import { sensitiveServiceGuard } from "@/backend/fns/_shared/security.server";

// Minimal chainable fake of the database client (synthetic ids only).
function fakeDb(opts: { rpc?: Record<string, unknown>; tables?: Record<string, unknown> }) {
  const calls: { fn: string; args: unknown }[] = [];
  const chain = (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order", "limit", "update", "in", "lt", "is"]) q[m] = () => q;
    q.single = async () => ({ data: opts.tables?.[table] ?? null });
    q.maybeSingle = q.single;
    q.then = (r: (v: unknown) => void) => r({ data: null, error: null });
    return q;
  };
  return {
    calls,
    from: chain,
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn, args });
      return { data: opts.rpc?.[fn] ?? null, error: null };
    },
  } as never as { calls: typeof calls };
}
const job = (engine: string, kind: "engine" | "step" | "prepare" = "engine") => ({
  row_id: "r1",
  run_id: "run1",
  org_id: "o1",
  engine,
  kind,
  attempts: 1,
});

describe("audit job queue worker", () => {
  it("runs an engine through the unchanged run_engine SQL", async () => {
    const db = fakeDb({ tables: { engine_jobs: { status: "done" } } });
    const out = await runJob(db as never, job("ncci"));
    expect(out.status).toBe("done");
    expect(db.calls[0]).toEqual({
      fn: "run_engine_job",
      args: { p_run: "run1", p_engine: "ncci", p_row: "r1" },
    });
  });
  it("reports a failed engine so the database can retry it", async () => {
    const db = fakeDb({
      tables: { engine_jobs: { status: "failed", error_code: "ENGINE_FAILED" } },
    });
    expect((await runJob(db as never, job("ar"))).status).toBe("failed");
  });
  it("takes at most 5 jobs per claim and records each result", async () => {
    const db = fakeDb({
      rpc: { audit_claim_jobs: [job("ncci")], audit_job_finish: "done" },
      tables: { engine_jobs: { status: "done" } },
    });
    await workOnce(db as never);
    expect(db.calls.find((c) => c.fn === "audit_claim_jobs")?.args).toEqual({ p_limit: 5 });
    expect(db.calls.find((c) => c.fn === "audit_job_finish")?.args).toMatchObject({
      p_row: "r1",
      p_status: "done",
    });
  });
  it("publish step is idempotent: a second run does not create another version", async () => {
    const db = fakeDb({
      tables: {
        audit_runs: { id: "run1", org_id: "o1", tier: 1, status: "scoring" },
        reports: { id: "rep2", version: 2 },
      },
    });
    const r = await publishQueued(db as never, "run1", 1, undefined);
    expect(r).toMatchObject({ already_published: true, version: 2 });
    expect(db.calls.find((c) => c.fn === "build_report_payload")).toBeUndefined();
  });
  it("browser sessions cannot call the audit worker", async () => {
    const res = await sensitiveServiceGuard(
      "audit-worker",
      new Request("http://x", { headers: {} }),
    );
    expect(res?.status).toBe(401);
  });
});
