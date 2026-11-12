import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import pkg from "../package.json";
import { SHEETJS_VERSION, quarterlyDue } from "../src/pages/admin/Reference";

const sql = readFileSync("supabase-source/migrations/0029_test_org_upload_allowlist.sql", "utf8");

describe("test organization upload allowlist", () => {
  it("opens uploads only globally or for the caller's own Test organization", () => {
    expect(sql).toMatch(
      /= 'true'::jsonb, false\)\s+or exists \(select 1 from organizations where id = public\.my_org_id\(\) and is_test\)/,
    );
  });
  it("Test flag defaults off for every practice", () => {
    expect(sql).toMatch(/is_test boolean not null default false/);
  });
  it("only an admin with a fresh identity check can change the flag, and it is logged", () => {
    const fn = sql.slice(sql.indexOf("function public.admin_set_org_test"));
    expect(fn.indexOf("security_require_step_up")).toBeLessThan(fn.indexOf("update organizations"));
    expect(fn).toMatch(/require_admin\(\)/);
    expect(fn).toMatch(/insert into audit_log/);
    expect(sql).toMatch(/raise exception 'The test flag can only be changed by an admin/);
  });
});

describe("SheetJS quarterly reminder", () => {
  it("shows the pinned version from package.json", () => {
    expect(pkg.dependencies.xlsx).toContain(`xlsx-${SHEETJS_VERSION}.tgz`);
    expect(SHEETJS_VERSION).toBe("0.20.3");
  });
  it("is Due in a new quarter and Up to date within the same quarter", () => {
    expect(quarterlyDue(null)).toBe("overdue");
    expect(quarterlyDue("2026-10-02T00:00:00Z", new Date("2026-12-31T00:00:00Z"))).toBe(
      "up_to_date",
    );
    expect(quarterlyDue("2026-09-30T00:00:00Z", new Date("2026-10-01T00:00:00Z"))).toBe("overdue");
  });
});
