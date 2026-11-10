import { expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  acquireComparisonLock,
  attemptCost,
  chunkCanStart,
  unresolvedAttempt,
  type Attempt,
} from "../tools/tier2-chunks";
import { passes } from "../tools/ai_regression_score";

const attempt: Attempt = {
  chunk: "synthetic",
  version: 4,
  index: 0,
  repair: false,
  status: "started",
  input_tokens: 0,
  output_tokens: 0,
  usage_complete: false,
};

it("caps each run at 30 cases", () => {
  expect(chunkCanStart(29, 0, 570000)).toBe(true);
  expect(chunkCanStart(30, 0, 570000)).toBe(false);
});
it("reserves both bounded original and repair calls before the execution deadline", () => {
  expect(chunkCanStart(0, 319999, 570000)).toBe(true);
  expect(chunkCanStart(0, 320000, 570000)).toBe(false);
});
it("never automatically repeats a started or unknown paid call", () => {
  expect(unresolvedAttempt([attempt], 4, 0)).toBe(true);
  expect(unresolvedAttempt([{ ...attempt, status: "unknown" }], 4, 0)).toBe(true);
  expect(unresolvedAttempt([attempt], 4, 1)).toBe(false);
});
it("counts original and repair usage while marking interrupted cost unknown", () => {
  const rows: Attempt[] = [
    {
      ...attempt,
      status: "received",
      input_tokens: 1000,
      output_tokens: 100,
      usage_complete: true,
    },
    {
      ...attempt,
      repair: true,
      status: "received",
      input_tokens: 1000,
      output_tokens: 100,
      usage_complete: true,
    },
    { ...attempt, index: 1, status: "unknown" },
  ];
  expect(attemptCost(rows, { input: 3, output: 15 })).toEqual({
    known_token_usd: 0.009,
    unknown_calls: 1,
  });
  expect(attemptCost(rows).known_token_usd).toBeNull();
});
it("excludes a pre-execution HTTP rejection from unknown billed calls", () => {
  expect(attemptCost([{ ...attempt, status: "rejected" }]).unknown_calls).toBe(0);
});
it("rejects simultaneous local runners and releases the lock on clean exit", () => {
  const dir = mkdtempSync(join(tmpdir(), "tier2-lock-"));
  const path = join(dir, "lock");
  try {
    const release = acquireComparisonLock(path);
    expect(() => acquireComparisonLock(path)).toThrow();
    release();
    acquireComparisonLock(path)();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
it("requires E/M 90% and procedure 95%, not rounded near-misses", () => {
  const metrics = {
    em_pct: 90,
    procedure_pct: 95,
    em_total: 204,
    procedure_total: 69,
    failed_cases: 0,
  };
  expect(passes(metrics, { em_pct: 90, procedure_pct: 95 })).toBe(true);
  expect(passes({ ...metrics, em_pct: 89.99 }, { em_pct: 90, procedure_pct: 95 })).toBe(false);
  expect(passes({ ...metrics, procedure_pct: 94.99 }, { em_pct: 90, procedure_pct: 95 })).toBe(
    false,
  );
  expect(passes({ ...metrics, failed_cases: 1 }, { em_pct: 90, procedure_pct: 95 })).toBe(false);
});
