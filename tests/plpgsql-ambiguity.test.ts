import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Guards the 42702 "ambiguous column" bug that broke claim uploads and Payer contracts.
const read = (f: string) => readFileSync(`supabase-source/migrations/${f}`, "utf8");

describe("plpgsql variable names do not clash with columns/aliases", () => {
  it("register_scrub_file uses v_id, not id", () => {
    const sql = read("0080_fix_register_scrub_file_ambiguous_id.sql");
    expect(sql).toMatch(/DECLARE v_id uuid/);
    expect(sql).toMatch(/WHERE files\.id=v_id/);
  });
  it("contract_dashboard uses v_out, not v (v is a subquery alias)", () => {
    const sql = read("0081_fix_contract_dashboard_ambiguous_v.sql");
    expect(sql).toMatch(/DECLARE v_out jsonb/);
    expect(sql).not.toMatch(/INTO v;/);
  });
});
