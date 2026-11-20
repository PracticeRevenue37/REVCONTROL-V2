import { expect, it } from "vitest";
import { coderCanOpenStaffPath } from "@/lib/auth-roles";

it("allows only coder work and personal account links", () => {
  for (const path of ["/admin/qa/", "/admin/qa/example", "/admin/appeals", "/admin/claims", "/admin/account"])
    expect(coderCanOpenStaffPath(path)).toBe(true);
  for (const path of ["/admin", "/admin/orgs", "/admin/orgs/example", "/admin/audits/example/report", "/admin/contracts", "/admin/security", "/admin/support", "/admin/qa-other"])
    expect(coderCanOpenStaffPath(path)).toBe(false);
});