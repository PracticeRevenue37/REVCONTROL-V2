import { describe, expect, it } from "vitest";
import {
  availability, easternToUtc, easternYmd, formatSlot, slotsForDay, validateSettings, validateWeeklyHours, SLOT_TEXT,
  type BookingSettings,
} from "../src/lib/booking/hours";

const base: BookingSettings = {
  weekly_hours: { "1": [{ start: "09:00", end: "11:00" }, { start: "13:00", end: "14:00" }], "3": [{ start: "10:00", end: "10:30" }] },
  blocked_dates: ["2027-01-11"],
  min_notice_minutes: 60,
  meeting_link: "https://teams.example.test/meet/1",
};
const early = new Date("2027-01-01T00:00:00Z");

describe("weekly hours", () => {
  it("makes 30-minute slots from every range on that weekday (Monday 2027-01-04)", () => {
    const slots = slotsForDay(base, "2027-01-04", [], early);
    expect(slots.map((s) => new Date(s).toISOString())).toEqual([
      "2027-01-04T14:00:00.000Z", "2027-01-04T14:30:00.000Z", "2027-01-04T15:00:00.000Z", "2027-01-04T15:30:00.000Z", "2027-01-04T18:00:00.000Z", "2027-01-04T18:30:00.000Z",
    ]);
  });
  it("offers nothing on days that are off or blocked", () => {
    expect(slotsForDay(base, "2027-01-05", [], early)).toEqual([]);
    expect(slotsForDay(base, "2027-01-11", [], early)).toEqual([]);
  });
  it("removes booked slots, past times and times inside the minimum notice", () => {
    const booked = ["2027-01-04T14:00:00.000Z"];
    const now = new Date("2027-01-04T14:45:00Z");
    expect(slotsForDay(base, "2027-01-04", booked, early)).not.toContain("2027-01-04T14:00:00.000Z");
    expect(slotsForDay(base, "2027-01-04", [], now)[0]).toBe("2027-01-04T15:45:00.000Z".replace("15:45", "18:00"));
  });
  it("lists only days that still have a slot", () => {
    const days = availability(base, "2027-01-01", "2027-01-15", [], early);
    expect(Object.keys(days)).toEqual(["2027-01-04", "2027-01-06", "2027-01-13"]);
  });
  it("handles daylight saving: 09:00 Eastern is 13:00Z in summer and 14:00Z in winter", () => {
    expect(easternToUtc("2027-07-05", "09:00").toISOString()).toBe("2027-07-05T13:00:00.000Z");
    expect(easternToUtc("2027-01-04", "09:00").toISOString()).toBe("2027-01-04T14:00:00.000Z");
    expect(easternToUtc("2027-03-14", "09:00").toISOString()).toBe("2027-03-14T13:00:00.000Z");
    expect(easternYmd(new Date("2027-01-04T03:00:00Z"))).toBe("2027-01-03");
  });
  it("formats the fixed Eastern text used in emails", () => {
    const t = formatSlot("2027-01-05T19:30:00Z");
    expect(t).toBe("Tue, Jan 5, 2027 at 2:30 PM ET");
    expect(SLOT_TEXT.test(t)).toBe(true);
  });
});

describe("settings validation", () => {
  it("accepts valid hours and refuses overlaps, off-grid times and reversed ranges", () => {
    expect(validateSettings(base)).toBeNull();
    expect(validateWeeklyHours({ "1": [{ start: "09:00", end: "12:00" }, { start: "11:30", end: "13:00" }] })).toMatch(/overlap/);
    expect(validateWeeklyHours({ "1": [{ start: "09:15", end: "12:00" }] })).toMatch(/:00 or :30/);
    expect(validateWeeklyHours({ "1": [{ start: "12:00", end: "09:00" }] })).toMatch(/end after/);
    expect(validateWeeklyHours({ "7": [] })).toBeTruthy();
  });
  it("requires an https meeting link, valid dates and bounded notice", () => {
    expect(validateSettings({ ...base, meeting_link: "http://x.test" })).toMatch(/https/);
    expect(validateSettings({ ...base, meeting_link: "https://a.test/<script>" })).toMatch(/https/);
    expect(validateSettings({ ...base, blocked_dates: ["2027-02-30"] })).toMatch(/Blocked/);
    expect(validateSettings({ ...base, min_notice_minutes: -1 })).toMatch(/notice/);
  });
});
