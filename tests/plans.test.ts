import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { canOpen, hasPaidAccess, isPaidPath } from "@/lib/plans";

describe("plan-based features", () => {
  it("free practice cannot open paid pages", () => {
    for (const p of ["/app/appeals", "/app/recovery", "/app/trends", "/app/alerts", "/app/claims", "/app/contracts"]) expect(isPaidPath(p)).toBe(true);
  });
  it("free pages stay open", () => {
    for (const p of ["/app", "/app/upload", "/app/onboarding", "/app/questionnaire", "/app/baa", "/app/audits/x/report", "/app/assistant", "/app/settings", "/app/support"]) expect(isPaidPath(p)).toBe(false);
  });
  it("Monitoring practices and staff get paid features; free practices do not", () => {
    expect(hasPaidAccess({ role: "practice_owner", plan: "free" })).toBe(false);
    expect(hasPaidAccess({ role: "practice_owner", plan: "monitoring" })).toBe(true);
    for (const role of ["admin", "coder", "sales"]) expect(hasPaidAccess({ role, plan: "free" })).toBe(true);
  });
  it("database gate covers paid data and still allows the free report appeal list", () => {
    const sql = readFileSync("supabase-source/migrations/0092_plan_pre_request_fail_safe.sql", "utf8");
    const re = new RegExp(sql.match(/~ '(\^[^']+)'/)![1]!);
    for (const p of ["/appeals", "/rpc/appeal_start", "/recovery_ledger", "/rpc/recovery_summary", "/monthly_metrics", "/monitoring_alerts", "/rpc/scrub_worklist", "/payer_contracts", "/rpc/contract_dashboard", "/connections"]) expect(re.test(p)).toBe(true);
    for (const p of ["/reports", "/audit_runs", "/rpc/report_appeal_list", "/rpc/contract_report_evidence", "/rpc/my_context"]) expect(re.test(p)).toBe(false);
  });
});
