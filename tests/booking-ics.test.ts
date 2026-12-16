import { describe, expect, it } from "vitest";
import { buildIcs } from "../src/lib/booking/ics";
import { bookingContactSchema, bookingRequestSchema } from "../src/lib/booking/schema";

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
