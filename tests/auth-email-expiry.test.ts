import { describe, expect, it } from "vitest";
import { AUTH_EMAIL_OTP_EXPIRY_SECONDS } from "../src/lib/email-templates/auth-notice";
import { PRACTICE_INVITATION_EXPIRY_SECONDS } from "../src/lib/email-templates";
import { readFileSync } from "node:fs";

describe("confirmed hosted email OTP expiration", () => {
  it("uses the confirmed 3600 seconds rather than an example expiry", () => {
    expect(AUTH_EMAIL_OTP_EXPIRY_SECONDS).toBe(3600);
  });
  it("keeps practice invitations at the issued seven-day lifetime, separate from auth", () => {
    expect(PRACTICE_INVITATION_EXPIRY_SECONDS).toBe(604800);
    const issuer = readFileSync("src/backend/fns/manage-users.server.ts", "utf8");
    expect(issuer).toContain("new Date(Date.now() + 7 * 864e5)");
  });
});