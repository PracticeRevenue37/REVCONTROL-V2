import { describe, expect, it } from "vitest";
import { buildIcs } from "../src/lib/booking/ics";
import { bookingContactSchema, bookingRequestSchema } from "../src/lib/booking/schema";
import { callRequestSchema } from "../src/lib/call-requests";

const uid = "00000000-0000-4000-8000-000000000001";
describe("calendar file", () => {
  it("builds a 30-minute UTC event with the meeting link", () => {
    const ics = buildIcs({ uid, startIso: "2027-01-05T19:30:00.000Z", link: "https://teams.example.test/m", now: new Date("2027-01-01T00:00:00Z") });
    expect(ics).toContain("DTSTART:20270105T193000Z");
    expect(ics).toContain("DTEND:20270105T200000Z");
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics).toContain(`UID:${uid}@revcontrolai.com`);
    expect(ics).toContain("LOCATION:https://teams.example.test/m");
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
  });
  it("marks cancellations and refuses bad input", () => {
    expect(buildIcs({ uid, startIso: "2027-01-05T19:30:00.000Z", link: "", cancelled: true })).toContain("STATUS:CANCELLED");
    expect(() => buildIcs({ uid: "x", startIso: "2027-01-05T19:30:00.000Z", link: "" })).toThrow();
    expect(() => buildIcs({ uid, startIso: "nope", link: "" })).toThrow();
  });
});

const contact = { name: "Synthetic Caller", practice: "Synthetic Practice", email: " Caller@Example.test ", phone: "+1 202 555 0123", topic: "review call", slot: "2027-01-05T19:30:00.000Z" };
describe("booking request schema", () => {
  it("normalizes and accepts a valid booking", () => {
    expect(bookingContactSchema.parse(contact).email).toBe("caller@example.test");
    expect(bookingRequestSchema.safeParse({ action: "book", contact, submission_key: uid }).success).toBe(true);
  });
  it("refuses free text, patient details, off-grid slots and caller identity fields", () => {
    expect(bookingContactSchema.safeParse({ ...contact, message: "chart" }).success).toBe(false);
    expect(bookingContactSchema.safeParse({ ...contact, practice: "Patient name: Jane Doe DOB 01/01/1980" }).success).toBe(false);
    expect(bookingContactSchema.safeParse({ ...contact, slot: "2027-01-05T19:15:00.000Z" }).success).toBe(false);
    expect(bookingContactSchema.safeParse({ ...contact, topic: "pricing" }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ action: "cancel", id: uid, org_id: "x" }).success).toBe(false);
  });
});

describe("phone numbers on booking and request forms", () => {
  const base = { name: "Synthetic Caller", practice: "Synthetic Practice", email: "caller@example.test", topic: "review call", slot: "2027-01-05T19:30:00.000Z" };
  it.each(["6316523106", "+1 631 652 3106", "(631) 652-3106"])("accepts %s on the booking form", (phone) => {
    expect(bookingContactSchema.safeParse({ ...base, phone }).success).toBe(true);
  });
  it.each(["6316523106", "+1 631 652 3106", "(631) 652-3106"])("accepts %s on the old request form", (phone) => {
    expect(callRequestSchema.safeParse({ name: "Synthetic Caller", practice: "Synthetic Practice", email: "caller@example.test", phone, day: "2099-01-05", start: "09:00", end: "10:00", timezone: "America/New_York", topic: "pricing" }).success).toBe(true);
  });
  it.each(["call me", "six three one", "631-ABC-3106", "123456"])("refuses %s", (phone) => {
    expect(bookingContactSchema.safeParse({ ...base, phone }).success).toBe(false);
    expect(callRequestSchema.safeParse({ name: "Synthetic Caller", practice: "Synthetic Practice", email: "caller@example.test", phone, day: "2099-01-05", start: "09:00", end: "10:00", timezone: "America/New_York", topic: "pricing" }).success).toBe(false);
  });
  it("still runs the patient-details check on name and practice", () => {
    expect(bookingContactSchema.safeParse({ ...base, phone: "6316523106", name: "Patient name: Jane Doe" }).success).toBe(false);
    expect(bookingContactSchema.safeParse({ ...base, phone: "6316523106", practice: "Patient name: Jane Doe" }).success).toBe(false);
  });
});
