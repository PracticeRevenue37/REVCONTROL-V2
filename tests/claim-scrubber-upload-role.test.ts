import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inspectUpload } from "@/lib/file-security";
import { parseDrafts } from "@/backend/fns/claim-scrubber.server";

describe("Claim scrubber upload role boundary and ISA15=T handling", () => {
  it("gates the upload button to practice users belonging to the active org", () => {
    const src = readFileSync("src/components/claims/ClaimScrubber.tsx", "utf8");
    expect(src).toContain(
      '(ctx?.role === "practice_owner" || ctx?.role === "practice_member") && ctx.org_id === orgId',
    );
    expect(src).toContain("Only practice users can upload unsubmitted claims.");
    expect(src).toContain('rpc<boolean>("has_signed_baa")');
    expect(src).toContain('rpc<boolean>("uploads_open")');
  });

  it("keeps Payer contracts management/CSV upload closed to coders in UI", () => {
    const shared = readFileSync("src/components/contracts/Contracts.tsx", "utf8");
    const adminPage = readFileSync("src/pages/admin/Contracts.tsx", "utf8");
    expect(shared).toContain('const manage = ["practice_owner", "admin"].includes(ctx?.role ?? "");');
    expect(adminPage).toContain('<RequireInternal roles={["admin"]}>');
  });

  it("accepts an 837P file with ISA15 test indicator T", async () => {
    const sample = [
      "ISA*00*          *00*          *ZZ*SUMMITTEST     *ZZ*TESTONLY       *261123*1426*^*00501*000000026*0*T*:~",
      "GS*HC*SUMMITTEST*TESTONLY*20261123*1426*26*X*005010X222A1~",
      "ST*837*0001*005010X222A1~",
      "BHT*0019*00*TEST01*20261123*1426*CH~",
      "NM1*85*2*SUMMIT TEST DERM*****XX*1234567893~",
      "NM1*IL*1*TEST*PATIENT****MI*MEM001~",
      "NM1*PR*2*TEST PAYER*****PI*PAY01~",
      "CLM*TESTCLM01*150***11:B:1*Y*A*Y*Y~",
      "HI*ABK:L309~",
      "LX*1~",
      "SV1*HC:99213*150*UN*1***1~",
      "DTP*472*D8*20261110~",
      "SE*11*0001~",
      "GE*1*26~",
      "IEA*1*000000026~",
    ].join("\n");
    const bytes = new TextEncoder().encode(sample);
    expect(inspectUpload(bytes)).toBe("837P");
    const drafts = await parseDrafts(bytes);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.lines).toHaveLength(1);
  });
});