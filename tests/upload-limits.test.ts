import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ZIP_LIMITS } from "@/lib/upload-archive";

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
  readdirSync("drizzle/migrations").find((f) => f.endsWith("_upload_batches_limits_queue.sql"))!,
);

describe("upload limits", () => {
  it("ZIP holds up to 100 files", () => expect(ZIP_LIMITS.files).toBe(100));
  it.skipIf(!hasPg)(
    "100 files/500 MB per upload, 50 MB per file, 300/day, admin raise, one-at-a-time queue (scratch Postgres)",
    () => {
      const dir = mkdtempSync(join(tmpdir(), "pglim-"));
      const run = (c: string) =>
        execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      run(`initdb -D ${dir}/d -A trust -U postgres >/dev/null`);
      run(`pg_ctl -D ${dir}/d -o "-k ${dir} -c listen_addresses=''" -w start >/dev/null`);
      try {
        const out = run(
          `psql -h ${dir} -U postgres -X -q -v ON_ERROR_STOP=1 -v migration=${migration} -f ${resolve("tests/sql/upload_limits.sql")}`,
        );
        expect(out).toContain("UPLOAD LIMITS PASSED");
      } finally {
        run(`pg_ctl -D ${dir}/d -m immediate stop >/dev/null`);
      }
    },
    60_000,
  );
});
