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
    expect(CALL_TEAM_EMAIL).toBe("revlensucontrolbilling@gmail.com"));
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
    expect(mail.text).toContain(contact.email);
    expect(mail.text).toContain(contact.phone);
    expect(mail.text).not.toContain("Secret chart narrative");
    expect(mail.text).not.toContain("Hidden Patient");
    expect(mail.text).not.toContain("99999");
  });
  it("refuses patient identifiers in an outbound contact field", () =>
    expect(() =>
      renderEmail(
        "call_request_team",
        { ...contact, practice: "Patient name: Jane Doe DOB 01/01/1980" },
        "https://example.test",
      ),
    ).toThrow());
  it("requires a bounded CAPTCHA and UUID key with no caller identity fields", () => {
    const value = {
      contact,
      captcha: "synthetic-token",
      submission_key: "00000000-0000-4000-8000-000000000001",
    };
    expect(callSubmissionSchema.safeParse(value).success).toBe(true);
    expect(callSubmissionSchema.safeParse({ ...value, org_id: "spoof" }).success).toBe(false);
    expect(callSubmissionSchema.safeParse({ ...value, captcha: "" }).success).toBe(false);
  });
});
