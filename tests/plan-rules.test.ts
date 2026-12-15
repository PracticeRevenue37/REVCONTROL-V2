import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { canOpen, planNeeded } from "@/lib/plans";
import { limitText } from "@/pages/public/Pricing";
import { mapDbError } from "@/backend/fns/start-audit.server";
import { planLimitText } from "@/lib/api";

const sql = readFileSync(
  "supabase-source/migrations/0131_plan_rules_free_summary_limits.sql",
  "utf8",
);

describe("plan rules", () => {
  it("menu follows the admin grid: moving the scrubber to Complete closes it for Essentials", () => {
    const grid = [{ feature_key: "claim_scrubber", in_essentials: false, in_complete: true }];
    expect(canOpen({ role: "practice_owner", plan: "essentials" }, "/app/claims", grid)).toBe(
      false,
    );
    expect(canOpen({ role: "practice_owner", plan: "complete" }, "/app/claims", grid)).toBe(true);
    expect(planNeeded("/app/claims", grid)).toBe("complete");
    // Removed from every plan: only staff can open it.
    const none = [{ feature_key: "appeals", in_essentials: false, in_complete: false }];
    expect(canOpen({ role: "practice_owner", plan: "complete" }, "/app/appeals", none)).toBe(false);
    expect(canOpen({ role: "admin", plan: "free" }, "/app/appeals", none)).toBe(true);
  });
  it("limit display: absent = not included, null = unlimited", () => {
    expect(limitText({ users: 1 }, "appeal_letters_month", " / month")).toBe("—");
    expect(limitText({ users: null }, "users", "")).toBe("Unlimited");
    expect(limitText({ chat_per_day: 20 }, "chat_per_day", " / day")).toBe("20 / day");
  });
  it("limit messages reach the user as written", () => {
    const msg =
      "PLAN_LIMIT: The Free Audit includes one audit every 12 months. Your next free audit is available from Nov 06, 2027.";
    expect(mapDbError(msg)).toEqual({
      code: "plan_limit",
      error:
        "The Free Audit includes one audit every 12 months. Your next free audit is available from Nov 06, 2027.",
    });
    expect(planLimitText("PLAN_LIMIT: Your Essentials plan includes 3 users.")).toBe(
      "Your Essentials plan includes 3 users.",
    );
    expect(planLimitText("PLAN_LIMIT: Your Free Audit plan includes 0 appeal letters a month, and this period's are used. Talk to us to raise the limit.")).toBe("Appeal letters aren't included in the Free Audit plan. Talk to us to upgrade.");
    const needed =
      "Your Complete plan includes 20 Tier 2 charts a quarter. This request needs 50 and 20 are left this quarter (0 used). Talk to us to raise the limit.";
    expect(planLimitText(`PLAN_LIMIT: ${needed}`)).toBe(needed);
    expect(mapDbError(`PLAN_LIMIT: ${needed}`)).toEqual({ code: "plan_limit", error: needed });
    expect(readFileSync("docs/0197_plan_limit_message.sql", "utf8")).toContain(
      "This request needs %s and %s are left this %s (%s used)",
    );
    expect(planLimitText("PLAN_LIMIT: Your Essentials plan includes 10 appeal letters a month, and this period's are used.")).toBe("Your Essentials plan includes 10 appeal letters a month, and this period's are used.");
  });
  it("server rules: 12-month free audit, re-audit allowance, top 3 findings, appendix gated", () => {
    expect(sql).toContain("interval '12 months'");
    expect(sql).toContain("interval '90 days'");
    expect(sql).toContain("rn <= 3");
    expect(sql).toContain("'^/(rpc/)?report_appeal_list$', true, true");
    expect(sql).toContain("'^/(rpc/)?request_tier2$', false, true");
    expect(sql).toMatch(/is_comp or rn <= 3 then v/); // compliance findings always in full
  });
});
