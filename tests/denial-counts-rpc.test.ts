import { describe, expect, it } from "vitest";
import { DenialCountError, denialClaimCounts } from "../src/backend/fns/run-audit.server";

// Behaviour of the denial-count read with a fake service client. No network, no database.
const RUN = "11111111-2222-3333-4444-555555555555";

function fakeDb(result: { data?: unknown; error?: unknown }) {
  const calls: { name: string; args: unknown }[] = [];
  const db = {
    rpc: (name: string, args: unknown) => {
      calls.push({ name, args });
      return Promise.resolve(result);
    },
  };
  return { db: db as never, calls };
}

describe("denialClaimCounts reads one RPC", () => {
  it("calls report_denial_counts_0211 with the run id and returns the three counts", async () => {
    const { db, calls } = fakeDb({
      data: { claims: 73, lines: 300, denied_claims: 120, fully_denied: 47, partially_denied: 73 },
    });
    const out = await denialClaimCounts(db, RUN);
    expect(calls).toEqual([{ name: "report_denial_counts_0211", args: { p_run_id: RUN } }]);
    expect(out).toEqual({ denied_claims: 120, fully_denied: 47, partially_denied: 73 });
  });

  it("returns null when the RPC returns no counts (run without a period)", async () => {
    const { db } = fakeDb({ data: null });
    expect(await denialClaimCounts(db, RUN)).toBeNull();
  });

  it("an RPC error becomes DENIAL_COUNTS_RPC_FAILED with no database text", async () => {
    const { db } = fakeDb({ error: { message: "column claim_id does not exist", code: "42703" } });
    const err = await denialClaimCounts(db, RUN).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DenialCountError);
    expect((err as DenialCountError).code).toBe("DENIAL_COUNTS_RPC_FAILED");
    expect((err as Error).message).toBe("DENIAL_COUNTS_RPC_FAILED");
  });

  it("a malformed result becomes DENIAL_COUNTS_INVALID", async () => {
    const { db } = fakeDb({
      data: { denied_claims: "120", fully_denied: 47, partially_denied: 73 },
    });
    const err = await denialClaimCounts(db, RUN).catch((e: unknown) => e);
    expect((err as DenialCountError).code).toBe("DENIAL_COUNTS_INVALID");
  });
});
