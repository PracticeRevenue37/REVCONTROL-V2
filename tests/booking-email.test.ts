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
  describe("built-in booking emails", () => {
    const data = { booking_when: "Tue, Jan 5, 2027 at 2:30 PM ET", booking_link: "https://teams.example.test/m/1", booking_practice: "Synthetic Practice" };
    it.each(["call_booked_practice", "call_rescheduled_practice"])("%s shows the time and meeting link", (t) => {
      const mail = renderEmail(t, data, "https://example.test");
      expect(mail.text).toContain("Tue, Jan 5, 2027 at 2:30 PM ET");
      expect(mail.text).toContain("https://teams.example.test/m/1");
      expect(mail.text).toContain("https://example.test/app/booking");
    });
    it("team mail names the practice and time but no contact details", () => {
      const mail = renderEmail("call_booked_team", { ...data, email: "caller@example.test", phone: "+1 202 555 0123", name: "Caller" }, "https://example.test");
      expect(mail.text).toContain("Synthetic Practice booked a call for Tue, Jan 5, 2027 at 2:30 PM ET");
      for (const v of ["caller@example.test", "+1 202 555 0123", "Caller\n"]) expect(mail.text).not.toContain(v);
      expect(mail.text).toContain("https://example.test/admin/support");
    });
    it("drops anything that is not a fixed-format time, https link or screened practice", () => {
      const mail = renderEmail("call_booked_practice", { booking_when: "Patient Jane Doe 01/01/1980", booking_link: "javascript:alert(1)", booking_practice: "x" }, "https://example.test");
      expect(mail.text).not.toContain("Jane Doe");
      expect(mail.text).not.toContain("javascript");
      expect(mail.text).toContain("the scheduled time");
      expect(renderEmail("call_booked_team", { ...data, booking_practice: "Patient name: Jane Doe" }, "https://example.test").text).toContain("A practice booked");
    });
    it("cancellation carries no meeting link", () => {
      expect(renderEmail("call_cancelled_practice", data, "https://example.test").text).not.toContain("teams.example.test");
    });
  });
});

describe("booking emails without a meeting link", () => {
  const data = { booking_when: "Tue, Jan 5, 2027 at 2:30 PM ET", booking_link: "", booking_practice: "Synthetic Practice", booking_phone: "+1 631 652 3106" };
  it("practice mail gives the phone number instead of promising a link", () => {
    const mail = renderEmail("call_booked_practice", data, "https://example.test");
    expect(mail.text).toContain("Our team will call you at +1 631 652 3106.");
    expect(mail.text).not.toContain("meeting link");
    expect(mail.html).not.toContain("meeting link");
  });
  it("rescheduled practice mail uses the same phone line", () => {
    expect(renderEmail("call_rescheduled_practice", data, "https://example.test").text).toContain("Our team will call you at +1 631 652 3106.");
  });
  it("team mail adds the phone line when no link is set", () => {
    const mail = renderEmail("call_booked_team", data, "https://example.test");
    expect(mail.text).toContain("Phone call: +1 631 652 3106.");
  });
  it("cancelled team mail carries no phone line", () => {
    expect(renderEmail("call_cancelled_team", data, "https://example.test").text).not.toContain("Phone call:");
  });
  it("keeps the link text when a link is set", () => {
    const mail = renderEmail("call_booked_practice", { ...data, booking_link: "https://teams.example.test/m/1" }, "https://example.test");
    expect(mail.text).toContain("Join with this meeting link: https://teams.example.test/m/1");
    expect(mail.text).not.toContain("Our team will call you");
    expect(renderEmail("call_booked_team", { ...data, booking_link: "https://teams.example.test/m/1" }, "https://example.test").text).not.toContain("Phone call:");
  });
  it("drops a phone value that is not a phone number", () => {
    const mail = renderEmail("call_booked_practice", { ...data, booking_phone: "Patient Jane Doe DOB 01/01/1980" }, "https://example.test");
    expect(mail.text).toContain("Our team will call you to confirm the time.");
    expect(mail.text).not.toContain("Jane Doe");
  });
});
