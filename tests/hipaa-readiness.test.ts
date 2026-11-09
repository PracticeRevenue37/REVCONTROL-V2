import { describe, expect, it, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { securityHeaderList, contentSecurityPolicy } from "../src/lib/security-headers";
import { needsCodeScreen, isStaffRole } from "../src/lib/mfa-policy";
import { ALERT_KINDS } from "../src/backend/fns/_shared/alerts.server";
import {
  encryptWithCurrent,
  decryptWithKey,
  currentKeyId,
  _resetKeyCache,
} from "../src/backend/fns/_shared/phi-keys.server";

const migration = readFileSync("drizzle/migrations/0032_hipaa_review_readiness.sql", "utf8");

describe("security headers", () => {
  const h = Object.fromEntries(securityHeaderList());
  it("sends X-Frame-Options DENY", () => expect(h["X-Frame-Options"]).toBe("DENY"));
  it("sends strict-origin-when-cross-origin referrer policy", () =>
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin"));
  it("sends HSTS for at least a year", () =>
    expect(
      Number(/max-age=(\d+)/.exec(h["Strict-Transport-Security"])?.[1]),
    ).toBeGreaterThanOrEqual(31536000));
  it("sends CSP and Permissions-Policy", () => {
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(h["Permissions-Policy"]).toContain("camera=()");
  });
  it("only frames the configured booking origin", () =>
    expect(contentSecurityPolicy("https://cal.example.com/x?y=1")).toContain(
      "https://cal.example.com",
    ));
});

describe("staff two-step sign-in", () => {
  it("admin, coder and sales must pass the code screen", () => {
    for (const r of ["admin", "coder", "sales"] as const) {
      expect(isStaffRole(r)).toBe(true);
      expect(needsCodeScreen(r, { currentLevel: "aal1", nextLevel: "aal1" })).toBe(true);
    }
  });
  it("the database function always requires it", () =>
    expect(migration).toMatch(/staff_mfa_required\(\)[^;]*SELECT true;/));
});

describe("brute-force lockout rule", () => {
  it("locks after 5 failures for 15 minutes", () => {
    expect(migration).toContain("failures+1>=5 THEN now()+interval '15 minutes'");
    expect(migration).toContain("'account_locked'");
    expect(migration).toContain("'security_lockout'");
  });
});

describe("audit log", () => {
  it("revokes update/delete from every role including the service role", () =>
    expect(migration).toMatch(
      /REVOKE UPDATE, DELETE, TRUNCATE ON public\.audit_log FROM PUBLIC, anon, authenticated, service_role/,
    ));
  it("has a daily chain-break alert", () => expect(ALERT_KINDS).toContain("audit_chain_broken"));
});

describe("PHI key rotation", () => {
  beforeEach(() => {
    _resetKeyCache();
    delete process.env["PHI_KEYS_PREVIOUS"];
    process.env["PHI_KEY"] = "old-secret";
    process.env["PHI_KEY_ID"] = "k1";
  });
  it("decrypts old values after rotating to a new key", async () => {
    const ct = await encryptWithCurrent("Jane Synthetic");
    _resetKeyCache();
    process.env["PHI_KEY"] = "new-secret";
    process.env["PHI_KEY_ID"] = "k2";
    process.env["PHI_KEYS_PREVIOUS"] = JSON.stringify({ k1: "old-secret" });
    expect(currentKeyId()).toBe("k2");
    expect(await decryptWithKey(ct, "k1")).toBe("Jane Synthetic");
    const re = await encryptWithCurrent(await decryptWithKey(ct, "k1"));
    expect(await decryptWithKey(re, "k2")).toBe("Jane Synthetic");
    await expect(decryptWithKey(re, "k1")).rejects.toThrow("PHI_DECRYPT_FAILED");
  });
});
