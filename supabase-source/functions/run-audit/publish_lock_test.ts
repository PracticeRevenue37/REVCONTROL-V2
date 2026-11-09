// Synthetic concurrency test: two simultaneous Tier 2 publishes -> ONE new report version.
// deno test --allow-env --allow-read --allow-net supabase-source/functions/run-audit
import "../_shared/test-env.ts";
import { assertEquals } from "jsr:@std/assert@1";
import { publish } from "./index.ts";

const RUN = "22222222-2222-2222-2222-222222222222";
function fakeDb() {
  const locks = new Set<string>();
  const reports: { id: string; version: number }[] = [];
  const db: any = {
    reportsInserted: () => reports.length,
    rpc: async (fn: string) =>
      fn === "build_report_payload"
        ? {
            data: { meta: { tier: 2 }, findings: [], totals: {}, kpis: [], checks: [] },
            error: null,
          }
        : { data: null, error: null },
    from(table: string) {
      const st: any = { op: "select", row: null };
      const done = async () => {
        await new Promise((r) => setTimeout(r, 1)); // force interleaving
        if (table === "audit_runs" && st.op === "select")
          return { data: { id: RUN, org_id: "o", tier: 2, status: "scoring" }, error: null };
        if (table === "report_publish_locks" && st.op === "insert") {
          if (locks.has(st.row.run_id))
            return { data: null, error: { code: "23505", message: "raw text must not leak" } };
          locks.add(st.row.run_id);
          return { data: null, error: null };
        }
        if (table === "reports" && st.op === "insert") {
          const r = { id: crypto.randomUUID(), version: reports.length + 1 };
          reports.push(r);
          return { data: r, error: null };
        }
        if (table === "reports" && st.op === "select")
          return { data: st.single ? (reports.at(-1) ?? null) : reports.slice(-1), error: null };
        return { data: st.single ? null : [], error: null };
      };
      const b: any = new Proxy(
        {},
        {
          get(_t, k) {
            if (k === "then") return (res: any, rej: any) => done().then(res, rej);
            if (k === "insert")
              return (row: any) => {
                st.op = "insert";
                st.row = row;
                return b;
              };
            if (k === "update" || k === "delete")
              return () => {
                st.op = String(k);
                return b;
              };
            if (k === "single" || k === "maybeSingle")
              return () => {
                st.single = true;
                return b;
              };
            return () => b;
          },
        },
      );
      return b;
    },
  };
  return db;
}

Deno.test("two simultaneous Tier 2 publishes create exactly one report version", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response("{}")) as typeof fetch; // crm-sync/send-email stubs
  try {
    const db = fakeDb();
    const [a, b] = await Promise.all([publish(db, RUN, null, null), publish(db, RUN, null, null)]);
    assertEquals(db.reportsInserted(), 1);
    const results = [a, b] as Record<string, unknown>[];
    assertEquals(results.filter((r) => r.already_published === true).length, 1);
    for (const r of results) assertEquals(JSON.stringify(r).includes("raw text"), false);
  } finally {
    globalThis.fetch = origFetch;
  }
});
