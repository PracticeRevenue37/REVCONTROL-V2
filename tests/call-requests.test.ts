import { describe, expect, it } from "vitest";
import {
  callAdminLink,
  callContactDetails,
  callRequestSchema,
  validateCallRequest,
} from "../src/lib/call-requests";

const input = {
  name: "Synthetic Caller",
  practice: "Synthetic Practice",
  email: " TEAM@example.invalid ",
  phone: "+1 202 555 0123",
  day: "2026-11-11",
  start: "09:00",
  end: "10:00",
  timezone: "Asia/Karachi",
  topic: "pricing",
  message: "",
};
describe("call request rules", () => {
  it("requires each contact and scheduling field", () => {
    for (const key of ["name", "practice", "email", "phone", "day", "start", "end", "timezone"])
      expect(callRequestSchema.safeParse({ ...input, [key]: "" }).success).toBe(false);
  });
  it("accepts 500 message characters", () =>
    expect(callRequestSchema.safeParse({ ...input, message: "x".repeat(500) }).success).toBe(true));
  it("rejects 501 message characters", () =>
    expect(callRequestSchema.safeParse({ ...input, message: "x".repeat(501) }).success).toBe(
      false,
    ));
  it("normalizes email", () =>
    expect(callRequestSchema.parse(input).email).toBe("team@example.invalid"));
  it("rejects invalid calendar days", () =>
    expect(callRequestSchema.safeParse({ ...input, day: "2026-02-30" }).success).toBe(false));
  it("rejects reversed windows", () =>
    expect(callRequestSchema.safeParse({ ...input, end: "08:00" }).success).toBe(false));
  it("rejects unknown time zones", () =>
    expect(callRequestSchema.safeParse({ ...input, timezone: "Not/AZone" }).success).toBe(false));
  it("rejects past days in the selected zone", () =>
    expect(() => validateCallRequest(input, new Date("2026-11-12T10:00:00Z"))).toThrow());
  it("rejects obvious patient identifiers", () =>
    expect(
      callRequestSchema.safeParse({ ...input, message: "Patient name: Jane Doe DOB 01/01/1980" })
        .success,
    ).toBe(false));
  it("rejects spoofed organization fields", () =>
    expect(callRequestSchema.safeParse({ ...input, org_id: "spoof" }).success).toBe(false));
  it("never forwards the message", () => {
    const v = callRequestSchema.parse({ ...input, message: "Private admin-only message" });
    expect(callContactDetails(v)).not.toHaveProperty("message");
    expect(JSON.stringify(callContactDetails(v))).not.toContain(v.message);
  });
  it("links a guest request to support, never to a guessed practice", () =>
    expect(
      callAdminLink("https://rcm-audit.lovable.app", "00000000-0000-4000-8000-000000000001", null),
    ).toBe(
      "https://rcm-audit.lovable.app/admin/support?call=00000000-0000-4000-8000-000000000001",
    ));
});
