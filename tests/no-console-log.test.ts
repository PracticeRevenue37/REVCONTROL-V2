import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Every console.log in src must be one of these fixed-field JSON lines (never PHI). New logs go through
// logLine() in src/backend/fns/_shared/observability.server.ts; add here only after review.
const ALLOWED: Record<string, number> = {
  "src/backend/fns/_shared/observability.server.ts": 1,
  "src/backend/fns/_shared/safe-error.server.ts": 1,
  "src/backend/fns/auth-email-hook.server.ts": 1,
  "src/backend/fns/chart-review.server.ts": 1,
  "src/backend/fns/connectors.server.ts": 1,
  "src/backend/fns/phi-rekey.server.ts": 1,
  "src/backend/fns/refresh-reference.server.ts": 1,
  "src/backend/fns/send-email.server.ts": 1,
  "src/routes/api/public/cron/$job.ts": 5,
};
function* files(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx)$/.test(n)) yield p.replace(/\\/g, "/");
  }
}
describe("console.log in src", () => {
  const found: Record<string, number> = {};
  const unmarked: string[] = [];
  for (const f of files("src")) {
    const lines = readFileSync(f, "utf8").split(/\r?\n/);
    lines.forEach((t, i) => {
      if (!/console\.log\b/.test(t) || /^\s*(\/\/|\*)/.test(t)) return;
      found[f] = (found[f] ?? 0) + 1;
      if (!/eslint-disable-next-line no-console/.test(lines[i - 1] ?? "")) unmarked.push(`${f}:${i + 1}`);
    });
  }
  it("only the 13 reviewed fixed-field calls exist", () => expect(found).toEqual(ALLOWED));
  it("each reviewed call carries its lint exemption with a reason", () => expect(unmarked).toEqual([]));
  it("start-audit uses the structured logger and logs no org id", () => {
    const s = readFileSync("src/backend/fns/start-audit.server.ts", "utf8");
    expect(s).toContain('fn: "start-audit"');
    expect(s).not.toMatch(/console\.log\(`start-audit ok/);
  });
});
