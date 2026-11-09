import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { feeOf, lineTag } from "@/components/recovery/RecoveryLedger";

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
  readdirSync("drizzle/migrations").find((f) => f.endsWith("_recovery_limits.sql"))!,
);

describe("recovery limits", () => {
  it("fee is a display estimate: 15% of $1,000 recovered", () => expect(feeOf(1000, 15)).toBe(150));
  it("tags below-minimum and unknown-deadline lines", () => {
    expect(
      lineTag(
        { status: "identified", kind: "denial" },
        { id: "x", deadline: null, below_min: true, skip_reason: null },
        25,
      ),
    ).toMatch(/^Below minimum \(\$25\.00\)/);
    expect(
      lineTag(
        { status: "identified", kind: "underpayment" },
        { id: "x", deadline: null, below_min: false, skip_reason: null },
        25,
      ),
    ).toBe("Appeal deadline unknown");
  });
  it.skipIf(!hasPg)(
    "$25 minimum, monthly cap with reset, past-deadline skip, admin code + reason (scratch Postgres)",
    () => {
      const dir = mkdtempSync(join(tmpdir(), "pgrec-"));
      const run = (c: string) =>
        execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      run(`initdb -D ${dir}/d -A trust -U postgres >/dev/null`);
      run(`pg_ctl -D ${dir}/d -o "-k ${dir} -c listen_addresses=''" -w start >/dev/null`);
      try {
        const out = run(
          `psql -h ${dir} -U postgres -X -q -v ON_ERROR_STOP=1 -v migration=${migration} -f ${resolve("tests/sql/recovery_limits.sql")}`,
        );
        expect(out).toContain("RECOVERY LIMITS PASSED");
      } finally {
        run(`pg_ctl -D ${dir}/d -m immediate stop >/dev/null`);
      }
    },
    60_000,
  );
});
