import { describe, expect, it } from "vitest";
import { reportReadError, reportIsCorrecting, hasFailedCheck } from "../src/lib/product-operations";
import { enoughHistory } from "../src/lib/monitoring";
import { canCreateOrganizationKey, canOpenEnterprise } from "../src/lib/enterprise";
import { directAiStatus } from "../src/lib/ai-connection";

describe("QA report safeguards", () => {
  it("recognizes correction state without treating a saved report or error as correction", () => {
    expect(reportIsCorrecting({ status: "correcting" })).toBe(true);
    expect(reportIsCorrecting({ id: "synthetic", payload: {} })).toBe(false);
    expect(reportIsCorrecting(null)).toBe(false);
    expect(reportIsCorrecting({ status: "forbidden" })).toBe(false);
  });
  it("missing, malformed and unauthorized reports share the same classification", () => {
    for (const code of ["PGRST116", "22P02", "42501"])
      expect(reportReadError({ code })).toBe("not_found");
    expect(reportReadError({ code: "503" })).toBe("unavailable");
    expect(reportReadError(null)).toBeNull();
  });
  it("failed checks are partial independently of a zero-dollar successful result", () => {
    expect(hasFailedCheck([{ status: "done" }, { status: "failed" }])).toBe(true);
    expect(hasFailedCheck([{ status: "done" }])).toBe(false);
  });
  it("fewer than six usable months never count as sufficient history", () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({
      month: `2026-0${i + 1}-01`,
      metric: "denial_rate",
      payer_id: null,
      value: 2,
    }));
    expect(enoughHistory(rows.slice(0, 5))).toBe(false);
    expect(enoughHistory(rows)).toBe(true);
    expect(enoughHistory([...rows.slice(0, 5), rows[0]])).toBe(false);
    expect(enoughHistory(rows.map((r) => ({ ...r, value: null })))).toBe(false);
  });
  it("API-key creation requires verified two-step assurance", () => {
    expect(canCreateOrganizationKey("aal1")).toBe(false);
    expect(canCreateOrganizationKey(undefined)).toBe(false);
    expect(canCreateOrganizationKey("aal2")).toBe(true);
  });
  it("ordinary practices cannot open enterprise controls without assigned membership", () => {
    expect(canOpenEnterprise("practice_owner", [])).toBe(false);
    expect(canOpenEnterprise("practice_member", [])).toBe(false);
    expect(canOpenEnterprise("admin", [])).toBe(true);
    expect(
      canOpenEnterprise("practice_owner", [
        { id: "synthetic", name: "Synthetic group", kind: "group" },
      ]),
    ).toBe(true);
  });
  it("both AI displays retain failure until an actual later outcome succeeds", () => {
    const failed = { at: "2026-11-06T16:21:00Z", ok: false };
    expect(directAiStatus(true, [failed], 0)).toBe("error");
    expect(directAiStatus(true, [failed, { at: "2026-11-09T14:00:00Z", ok: true }], 0)).toBe(
      "connected",
    );
    expect(directAiStatus(true, [{ at: "2026-11-09T14:00:00Z", ok: true }], 1)).toBe("error");
    expect(directAiStatus(true, [], 0)).toBe("no_calls");
    expect(directAiStatus(true, null, 0)).toBe("unavailable");
    expect(directAiStatus(false, [failed], 0)).toBe("not_configured");
  });
});
