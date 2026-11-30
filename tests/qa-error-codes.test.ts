import { expect, it, vi } from "vitest";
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
it("DEF-06: suppresses logging only for truly empty or aborted results while returning no-data", async () => {
  const report = vi.fn();
  await expect(
    loadQaRpc(
      "qa_personal_metrics",
      QA_EMPTY_METRICS,
      {},
      async () => ({ data: null, error: null, status: 200 }),
      report,
    ),
  ).resolves.toEqual(QA_EMPTY_METRICS);
  await expect(
    loadQaRpc(
      "qa_agreement_stats",
      QA_EMPTY_AGREEMENT_STATS,
      {},
      async () => ({ data: null, error: { code: "PGRST116", message: "0 rows" }, status: 406 }),
      report,
    ),
  ).resolves.toEqual(QA_EMPTY_AGREEMENT_STATS);
  await expect(
    loadQaRpc(
      "qa_coder_queue",
      [],
      {},
      async () => ({ data: null, error: { code: "", message: "AbortError" }, status: 0 }),
      report,
    ),
  ).resolves.toEqual([]);
  expect(report).not.toHaveBeenCalled();
});
it("DEF-06: keeps no-data in UI but still logs real RPC failures", async () => {
  const report = vi.fn();
  await expect(
    loadQaRpc(
      "qa_coder_queue",
      [],
      {},
      async () => ({ data: null, error: { code: "", message: "TypeError: Failed to fetch" }, status: 0 }),
      report,
    ),
  ).resolves.toEqual([]);
  await expect(
    loadQaRpc(
      "qa_agreement_stats",
      QA_EMPTY_AGREEMENT_STATS,
      {},
      async () => ({ data: null, error: { code: "42P01", message: "missing relation" }, status: 500 }),
      report,
    ),
  ).resolves.toEqual(QA_EMPTY_AGREEMENT_STATS);
  await expect(
    loadQaRpc(
      "qa_prompt_learning",
      [],
      {},
      async () => ({ data: null, error: { code: "", message: "internal error" }, status: 500 }),
      report,
    ),
  ).resolves.toEqual([]);
  expect(report).toHaveBeenCalledTimes(3);
  expect(report).toHaveBeenNthCalledWith(1, "rpc", "qa_coder_queue", "RPC_UNCODED", "rpc");
  expect(report).toHaveBeenNthCalledWith(2, "rpc", "qa_agreement_stats", "42P01", "rpc");
  expect(report).toHaveBeenNthCalledWith(3, "rpc", "qa_prompt_learning", "HTTP_500", "rpc");
});
it("DEF-06: QA read loader still enforces session expiry and permission denials", async () => {
  const report = vi.fn();
  await expect(
    loadQaRpc(
      "qa_coder_queue",
      [],
      {},
      async () => ({ data: null, error: { code: "PGRST301", message: "JWT expired" }, status: 401 }),
      report,
    ),
  ).rejects.toThrow("Please sign in again");
  await expect(
    loadQaRpc(
      "qa_coder_queue",
      [],
      {},
      async () => ({ data: null, error: { code: "42501", message: "permission denied" }, status: 403 }),
      report,
    ),
  ).rejects.toThrow("Please verify your identity again or try again later.");
  expect(report).toHaveBeenCalledTimes(1);
  expect(report).toHaveBeenCalledWith("rpc", "qa_coder_queue", "42501", "rpc");
});
