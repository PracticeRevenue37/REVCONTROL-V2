import { describe, expect, it } from "vitest";
import { AUTH_EMAIL_OTP_EXPIRY_SECONDS } from "../src/lib/email-templates/auth-notice";

describe("confirmed hosted email OTP expiration", () => {
  it("uses the confirmed 3600 seconds rather than an example expiry", () => {
    expect(AUTH_EMAIL_OTP_EXPIRY_SECONDS).toBe(3600);
  });
});