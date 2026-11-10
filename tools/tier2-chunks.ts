import { openSync, closeSync, unlinkSync } from "node:fs";

export type Attempt = {
  chunk: string;
  version: number;
  index: number;
  repair: boolean;
  status: "started" | "received" | "rejected" | "unknown";
  input_tokens: number;
  output_tokens: number;
  usage_complete: boolean;
};

export function chunkCanStart(completed: number, elapsedMs: number, budgetMs: number) {
  return completed < 30 && elapsedMs + 250000 < budgetMs;
}

export function unresolvedAttempt(attempts: Attempt[], version: number, index: number) {
  return attempts.some(
    (a) => a.version === version && a.index === index && ["started", "unknown"].includes(a.status),
  );
}

export function attemptCost(attempts: Attempt[], price?: { input: number; output: number }) {
  const known = attempts.filter((a) => a.usage_complete);
  return {
    known_token_usd: price
      ? known.reduce(
          (n, a) => n + (a.input_tokens * price.input + a.output_tokens * price.output) / 1e6,
          0,
        )
      : null,
    unknown_calls: attempts.filter((a) => !a.usage_complete && a.status !== "rejected").length,
  };
}

export function acquireComparisonLock(path: string) {
  const fd = openSync(path, "wx", 0o600);
  return () => {
    closeSync(fd);
    unlinkSync(path);
  };
}
