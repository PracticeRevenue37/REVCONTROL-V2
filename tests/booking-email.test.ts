import { describe, expect, it } from "vitest";
import { renderEmail } from "@/lib/email-templates";
import { CALL_TEAM_EMAIL, callSubmissionSchema } from "@/lib/call-requests";
const contact = {
  name: "Synthetic Business Caller",
  practice: "Synthetic Practice",
  email: "caller@example.test",
  phone: "+1 202 555 0123",
  day: "2026-12-01",
  start: "09:00",
  end: "10:00",
  timezone: "America/New_York",
  topic: "pricing",
};
describe("booking delivery", () => {
  it("uses the approved team inbox", () =>
    expect(CALL_TEAM_EMAIL).toBe("info@revcontrolai.com"));
  it.each(["call_request_team", "admin_alert", "admin_monitoring_review", "admin_new_signup"])(
    "%s does not claim the team inbox has a platform account",
    (template) => {
      const { html, text } = renderEmail(template, contact, "https://example.test");
      for (const body of [html, text])
        expect(body).not.toContain("because you have an account on the REVCONTROL audit platform");
    },
  );
  it("keeps the customer email account notice in both formats", () => {
    const { html, text } = renderEmail("report_ready", {}, "https://example.test");
    for (const body of [html, text])
      expect(body).toContain("because you have an account on the REVCONTROL audit platform");
  });
  it("renders only business contact fields even with adversarial queued content", () => {
    const mail = renderEmail(
      "call_request_team",
      {
        ...contact,
        message: "Secret chart narrative",
        patient_name: "Hidden Patient",
        dollar_impact: "99999",
      },
      "https://example.test",
    );
    expect(mail.text).not.toContain(contact.email);
    expect(mail.text).not.toContain(contact.phone);
    expect(mail.text).not.toContain("Secret chart narrative");
    expect(mail.text).not.toContain("Hidden Patient");
    expect(mail.text).not.toContain("99999");
  });
  it("discards patient identifiers supplied as contact fields", () => {
    const mail = renderEmail("call_request_team", { ...contact, practice: "Patient name: Jane Doe DOB 01/01/1980" }, "https://example.test");
    expect(mail.text).not.toContain("Jane Doe");
    expect(mail.html).not.toContain("01/01/1980");
  });
  it("accepts a UUID key without CAPTCHA and refuses caller identity fields", () => {
    const value = {
      contact,
      submission_key: "00000000-0000-4000-8000-000000000001",
    };
    expect(callSubmissionSchema.safeParse(value).success).toBe(true);
    expect(callSubmissionSchema.safeParse({ ...value, org_id: "spoof" }).success).toBe(false);
    expect(callSubmissionSchema.safeParse({ ...value, submission_key: "invalid" }).success).toBe(false);
  });
  it("preserves the issued invitation token and real expiration", () => {
    const path = `/accept-invite?token=${"a".repeat(64)}`;
    const email = renderEmail("invite", { path, expires_at: "2026-11-27T13:00:00Z", practice: "Synthetic Practice", inviter: "Synthetic Owner" }, "https://example.test");
    expect(email.text).toContain(`https://example.test${path}`);
    expect(email.text).not.toContain("2026-11-27T13:00:00Z");
  });
});
