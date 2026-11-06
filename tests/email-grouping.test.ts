import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderEmail } from "@/lib/email-templates";

const hasPg = (() => { try { execSync("command -v initdb pg_ctl psql", { stdio: "ignore" }); return true; } catch { return false; } })();
const migration = resolve("drizzle/migrations", readdirSync("drizzle/migrations").find((f) => f.endsWith("_group_upload_problem_emails.sql"))!);

describe("upload-problem email grouping", () => {
  it.skipIf(!hasPg)("44 rejected files in one upload -> 1 email; 30-min follow-up; max 5/day (scratch Postgres)", () => {
    const dir = mkdtempSync(join(tmpdir(), "pggroup-")), sock = dir;
    // Postgres refuses root; the sandbox runs as root, CI does not.
    const root = process.getuid?.() === 0;
    if (root) execSync(`chmod 777 ${dir} && chmod o+r tests/sql/upload_problem_grouping.sql ${migration}`);
    const run = (c: string) => execSync(root ? `runuser -u nobody -- sh -c ${JSON.stringify(c)}` : c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    run(`initdb -D ${dir}/d -A trust -U postgres >/dev/null`);
    run(`pg_ctl -D ${dir}/d -o "-k ${sock} -c listen_addresses=''" -w start >/dev/null`);
    try {
      const out = run(`psql -h ${sock} -U postgres -X -q -v ON_ERROR_STOP=1 -v migration=${migration} -f ${resolve("tests/sql/upload_problem_grouping.sql")}`);
      expect(out).toContain("UPLOAD PROBLEM GROUPING PASSED");
    } finally { run(`pg_ctl -D ${dir}/d -m immediate stop >/dev/null`); }
  }, 60_000);

  it("renders the grouped subject with counts and the Upload Center link", () => {
    const e = renderEmail("upload_problem", { count: 12, total: 15, practice: "Test" } as never, "https://x.test");
    expect(e.subject).toBe("12 of 15 files in your upload need attention");
    expect(e.html).toContain("https://x.test/app/upload");
    expect(renderEmail("upload_problem", { count: 3, total: 3, follow_up: true } as never, "").subject).toBe("More upload problems: 3 of 3 files in your upload need attention");
  });
});
