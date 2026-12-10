import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  samFileName,
  samRowsFromZip,
  SAM_DAILY_CALL_CAP,
} from "@/backend/fns/sam-reference.server";
import { samKeyAlert } from "@/backend/fns/_shared/alerts.server";
import { TURNSTILE_TEST_SITE_KEY } from "@/lib/turnstile-keys";
import { contentSecurityPolicy } from "@/lib/security-headers";

const H =
  '"Classification","Name","Prefix","First","Middle","Last","Suffix","Address 1","Address 2","Address 3","Address 4","City","State / Province","Country","Zip Code","Open Data Flag","Blank (Deprecated)","Unique Entity ID","Exclusion Program","Excluding Agency","CT Code","Exclusion Type","Additional Comments","Active Date","Termination Date","Record Status","Cross-Reference","SAM Number","CAGE","NPI","Creation_Date"';
const row = (cls: string, first: string, last: string, term: string, npi = "") =>
  `"${cls}","","","${first}","","${last}","","","","","","Town","TX","USA","","","","","Reciprocal","HHS","","Prohibition","note, with comma","2024-01-02","${term}","Active","","S1","","${npi}","2024-01-02"`;

describe("SAM.gov daily extract", () => {
  it("names the daily file by 2-digit year and day of year", () => {
    expect(samFileName(new Date("2026-10-28T12:00:00Z"))).toBe(
      "SAM_Exclusions_Public_Extract_V2_26301.ZIP",
    );
    expect(samFileName(new Date("2027-01-01T00:00:00Z"))).toBe(
      "SAM_Exclusions_Public_Extract_V2_27001.ZIP",
    );
  });
  it("keeps active individuals only (synthetic rows)", () => {
    const csv = [
      H,
      row("Individual", "Testa", "Synthetica", "Indefinite", "1234567893"),
      row("Firm", "", "Acme", ""),
      row("Individual", "Old", "Expired", "2001-01-01"),
    ].join("\n");
    const rows = samRowsFromZip(zipSync({ "x.CSV": strToU8(csv) }));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      first_name: "Testa",
      last_name: "Synthetica",
      npi: "1234567893",
      termination_date: null,
    });
  });
  it("stays well under the ~10 calls/day personal key limit", () => {
    expect(SAM_DAILY_CALL_CAP).toBeLessThanOrEqual(6);
  });
  it("alerts admins when the key is rejected or missing, not for other failures", () => {
    expect(samKeyAlert("SAM_KEY_REJECTED")).toMatch(/Renew/);
    expect(samKeyAlert("SAM_KEY_MISSING")).toMatch(/not set/);
    expect(samKeyAlert("SAM_DOWNLOAD_FAILED")).toBeNull();
  });
});

describe("Turnstile", () => {
  it("uses Cloudflare's official test site key in preview", () => {
    expect(TURNSTILE_TEST_SITE_KEY).toBe("1x00000000000000000000AA");
  });
  it("security policy still allows challenges.cloudflare.com for scripts and frames", () => {
    const csp = contentSecurityPolicy(undefined, "abc", false);
    expect(csp).toMatch(/script-src[^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toMatch(/frame-src[^;]*https:\/\/challenges\.cloudflare\.com/);
  });
});

import { isCaptchaFailure } from "@/lib/turnstile.server";
describe("sign-in service CAPTCHA detection", () => {
  it("recognises the sign-in service's CAPTCHA rejection", () => {
    expect(isCaptchaFailure({ error_code: "captcha_failed" })).toBe(true);
    expect(
      isCaptchaFailure({ error_code: "otp_disabled", msg: "Signups not allowed for otp" }),
    ).toBe(false);
  });
});

import { TURNSTILE_FAILED_TEXT } from "@/components/Turnstile";
import { readFileSync } from "node:fs";
describe("Turnstile failure fallback", () => {
  it("failure reports store only a short code, never email or IP", () => {
    const src = readFileSync("src/routes/api/public/turnstile-config.ts", "utf8");
    const insert = src.slice(src.indexOf("security_events"));
    expect(insert).toContain("kind: `turnstile_failed:${code}@${host}:${flow}`");
    expect(insert.split("\n")[0]).not.toMatch(/email|ip_hash/);
    expect(TURNSTILE_FAILED_TEXT).toContain("turn off VPN or ad-blockers");
  });
});
