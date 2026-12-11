// Migration 0192 on a scratch Postgres: providers from claim files are insert-only and idempotent,
// the Providers step can be skipped by the owner only, and the new functions are not callable by the wrong role.
import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const migration = resolve("supabase-source/migrations/0192_onboarding_easier.sql");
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

describe("migration 0192 (easier onboarding)", () => {
  it("every new security definer function pins search_path and revokes public/anon", () => {
    const sql = readFileSync(migration, "utf8");
    const definers = sql.split("CREATE OR REPLACE FUNCTION").slice(1);
    expect(definers).toHaveLength(3);
    for (const fn of definers) {
      expect(fn).toContain("SECURITY DEFINER");
      expect(fn).toContain("SET search_path TO 'public'");
    }
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.defer_providers_step() FROM PUBLIC, anon, service_role;");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.add_providers_from_claims(uuid, jsonb, text) FROM PUBLIC, anon, authenticated;");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.onboarding_status() FROM PUBLIC, anon;");
    expect(sql).not.toMatch(/\b(DROP|TRUNCATE|DELETE)\b/i);
    expect(sql).not.toMatch(/CREATE POLICY|ALTER POLICY|ROW LEVEL SECURITY/i);
  });
  it.skipIf(!hasPg)(
    "providers from claims: idempotent, never overwrites, worker-only; skip is owner-only (scratch Postgres)",
    () => {
      const dir = mkdtempSync(join(tmpdir(), "pg0192-"));
      const run = (c: string) =>
        execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      run(`initdb -D ${dir}/d -A trust -U postgres >/dev/null`);
      run(`pg_ctl -D ${dir}/d -o "-k ${dir} -c listen_addresses=''" -w start >/dev/null`);
      try {
        const out = run(
          `psql -h ${dir} -U postgres -X -q -v ON_ERROR_STOP=1 -v migration=${migration} -f ${resolve("tests/sql/providers_from_claims.sql")}`,
        );
        expect(out).toContain("ONBOARDING 0192 PASSED");
      } finally {
        run(`pg_ctl -D ${dir}/d -m immediate stop >/dev/null`);
      }
    },
    60_000,
  );
});
