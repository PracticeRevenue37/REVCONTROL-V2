import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { ESSENTIALS_EXTRAS } from "@/lib/plans";

describe("Approved seven code-only fixes", () => {
  it("preserves ?next= across /login -> /mfa -> destination", () => {
    const login = readFileSync("src/pages/public/Login.tsx", "utf8");
    const mfa = readFileSync("src/pages/public/Mfa.tsx", "utf8");
    expect(login).toContain("/mfa?next=${encodeURIComponent(destination)}");
    expect(mfa).toContain('q.get("next")');
    expect(mfa).toContain("const home = safeNext ??");
  });

  it("trims email, clears loading on null user, and separates partial profile save errors", () => {
    const src = readFileSync("src/components/practice/MyProfileCard.tsx", "utf8");
    expect(src).toContain("if (!user) {\n        setLoading(false);");
    expect(src).toContain("const nextEmail = email.trim();");
    expect(src).toContain("Check your current and new email inboxes");
    expect(src).toContain("Your name and phone were saved");
  });

  it("keeps password update success separate from notification failure and uses shared signOut on Reset", () => {
    const settings = readFileSync("src/components/settings/PasswordSettings.tsx", "utf8");
    const reset = readFileSync("src/pages/public/Reset.tsx", "utf8");
    expect(settings).toContain('notifySecurityChange("password_changed").catch(() => null)');
    expect(reset).toContain('notifySecurityChange("password_changed").catch(() => null)');
    expect(reset).toContain("const { signOut } = useAuth();");
    expect(reset).not.toContain("supabase.auth.signOut()");
  });

  it("aligns plan and OpenAPI copy while Appeals is staff-only and Enterprise is off", () => {
    expect(ESSENTIALS_EXTRAS.join(" ")).not.toContain("Appeals workbench");
    const openapi = readFileSync("src/data/enterprise-openapi.json", "utf8");
    expect(openapi).not.toContain("rotate/revoke in Groups & partners");
  });

  it("stamps reaudit_reminded_at only after queue_email succeeds and retires legacy send-email", () => {
    const jobs = readFileSync("src/backend/fns/daily-jobs.server.ts", "utf8");
    expect(jobs).toContain("const { error: qErr } = await db.rpc(\"queue_email\"");
    expect(jobs).toContain("if (qErr) continue;");
    expect(existsSync("supabase-source/functions/send-email/index.ts")).toBe(false);
  });

  it("computes Organizations Waiting 48h+ from report_delivered_at and omits raw codes from Trends UI", () => {
    const orgs = readFileSync("src/pages/admin/Orgs.tsx", "utf8");
    const trends = readFileSync("src/components/monitoring/Trends.tsx", "utf8");
    expect(orgs).toContain("r.report_delivered_at");
    expect(orgs).not.toContain('key === "report_delivered" && Date.now() - Date.parse(r.created_at)');
    expect(trends).not.toContain("(${endpoint}: ${code})");
    expect(trends).toContain('reportCallError("rpc", endpoint, code ?? "READ_FAILED")');
  });
});