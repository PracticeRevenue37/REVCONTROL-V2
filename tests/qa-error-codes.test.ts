import { expect, it } from "vitest";
import { fixedCallCode, sessionRefusal } from "../src/lib/call-errors";
import { QA_EMPTY_AGREEMENT_STATS, QA_EMPTY_METRICS, loadQaRpc } from "../src/lib/qa-read";
it("retains SQLSTATE and API fixed codes, never arbitrary provider text", () => {
  expect(fixedCallCode({ code: "42501" }, "RPC_UNCODED")).toBe("42501");
  expect(fixedCallCode({ code: "PGRST301" }, "RPC_UNCODED")).toBe("PGRST301");
  expect(fixedCallCode({ code: "patient-private-provider-text" }, "RPC_UNCODED")).toBe(
    "RPC_UNCODED",
  );
});
it("session expiry is distinct from tenant/step-up denial", () => {
  expect(sessionRefusal({ code: "PGRST301" })).toBe(true);
  expect(sessionRefusal({ status: 401 })).toBe(true);
  expect(sessionRefusal({ code: "42501" })).toBe(false);
});
it("DEF-06: QA read loader returns no-data fallback on empty or uncoded RPC errors", async () => {
  await expect(
    loadQaRpc("qa_coder_queue", [], {}, async () => ({
      data: null,
      error: { code: "", message: "TypeError: Failed to fetch" },
      status: 0,
    })),
  ).resolves.toEqual([]);
  await expect(
    loadQaRpc("qa_personal_metrics", QA_EMPTY_METRICS, {}, async () => ({
      data: null,
      error: null,
      status: 200,
    })),
  ).resolves.toEqual(QA_EMPTY_METRICS);
  await expect(
    loadQaRpc("qa_agreement_stats", QA_EMPTY_AGREEMENT_STATS, {}, async () => ({
      data: null,
      error: { code: "PGRST116", message: "0 rows" },
      status: 406,
    })),
  ).resolves.toEqual(QA_EMPTY_AGREEMENT_STATS);
});
it("DEF-06: QA read loader still enforces session expiry and permission denials", async () => {
  await expect(
    loadQaRpc("qa_coder_queue", [], {}, async () => ({
      data: null,
      error: { code: "PGRST301", message: "JWT expired" },
      status: 401,
    })),
  ).rejects.toThrow("Please sign in again");
  await expect(
    loadQaRpc("qa_coder_queue", [], {}, async () => ({
      data: null,
      error: { code: "42501", message: "permission denied" },
      status: 403,
    })),
  ).rejects.toThrow("Please verify your identity again or try again later.");
});
