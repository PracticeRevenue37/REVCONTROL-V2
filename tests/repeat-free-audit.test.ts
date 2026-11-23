import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderEmail } from "@/lib/email-templates";

// Postgres refuses root; CI runs this as a normal user.
const hasPg =
  process.getuid?.() !== 0 &&
  (() => {
    try {
      execSync("command -v initdb pg_ctl psql", { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  })();
const migration = resolve(
  "drizzle/migrations",
  readdirSync("drizzle/migrations").find((f) => f.endsWith("_repeat_free_audit_detection.sql"))!,
);

describe("repeat free audit detection", () => {
  it("decline email names no other practice and no reason", () => {
    const e = renderEmail("repeat_audit_declined", { practice: "Lakeside" }, "https://x.test");
    expect(e.subject).not.toContain("Lakeside");
    expect(e.text).not.toContain("Lakeside");
    expect(e.text).not.toMatch(/duplicate|repeat|NPI|tax/i);
  });
  it.skipIf(!hasPg)(
    "group NPI / tax+name / NPIs / claim hashes hold; signals, paid and TEST never hold; admin approve/reject logged (scratch Postgres)",
    () => {
      const dir = mkdtempSync(join(tmpdir(), "pgrep-"));
      const run = (c: string) =>
        execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      run(`initdb -D ${dir}/d -A trust -U postgres >/dev/null`);
      run(`pg_ctl -D ${dir}/d -o "-k ${dir} -c listen_addresses=''" -w start >/dev/null`);
      try {
        const out = run(
          `psql -h ${dir} -U postgres -X -q -v ON_ERROR_STOP=1 -v migration=${migration} -f ${resolve("tests/sql/repeat_free_audit.sql")}`,
        );
        expect(out).toContain("REPEAT FREE AUDIT PASSED");
      } finally {
        run(`pg_ctl -D ${dir}/d -m immediate stop >/dev/null`);
      }
    },
    60_000,
  );
});
