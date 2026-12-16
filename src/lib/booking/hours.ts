// Weekly-hours rules for built-in booking. Pure and browser-safe; mirrored by SQL in docs/0199_BOOKING_RUN.sql.
// All business hours are Eastern Time; every slot is 30 minutes on the :00/:30 grid.
export const BOOKING_TZ = "America/New_York";
export const SLOT_MINUTES = 30;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export type Range = { start: string; end: string };
/** Keys "0".."6" (0 = Sunday). A missing or empty day is off. */
export type WeeklyHours = Record<string, Range[]>;
export type BookingSettings = {
  weekly_hours: WeeklyHours;
  blocked_dates: string[];
  min_notice_minutes: number;
  meeting_link: string;
};
export const DEFAULT_SETTINGS: BookingSettings = {
  weekly_hours: {},
  blocked_dates: [],
  min_notice_minutes: 240,
  meeting_link: "",
};
export const MAX_NOTICE_MINUTES = 60 * 24 * 30;
export const MAX_WINDOW_DAYS = 62;

const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function isYmd(s: unknown): s is string {
  if (typeof s !== "string" || !YMD.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const isMeetingLink = (s: unknown): s is string =>
  typeof s === "string" && s.length <= 300 && /^https:\/\/[^\s<>"'\\]+$/.test(s);

/** Returns a plain-language problem, or null when the hours are usable. */
export function validateWeeklyHours(h: unknown): string | null {
  if (!h || typeof h !== "object" || Array.isArray(h)) return "Weekly hours are invalid.";
  for (const [day, ranges] of Object.entries(h as Record<string, unknown>)) {
    if (!/^[0-6]$/.test(day) || !Array.isArray(ranges)) return "Weekly hours are invalid.";
    const name = WEEKDAYS[Number(day)];
    const parsed: [number, number][] = [];
    for (const r of ranges as Partial<Range>[]) {
      if (!r || !HHMM.test(r.start ?? "") || !HHMM.test(r.end ?? "")) return `${name}: enter times like 09:00.`;
      const [a, b] = [toMin(r.start!), toMin(r.end!)];
      if (a % SLOT_MINUTES || b % SLOT_MINUTES) return `${name}: use :00 or :30 times.`;
      if (a >= b) return `${name}: a range must end after it starts.`;
      parsed.push([a, b]);
    }
    parsed.sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < parsed.length; i++)
      if (parsed[i][0] < parsed[i - 1][1]) return `${name}: time ranges must not overlap.`;
  }
  return null;
}
export function validateSettings(s: BookingSettings): string | null {
  const bad = validateWeeklyHours(s.weekly_hours);
  if (bad) return bad;
  if (!s.blocked_dates.every(isYmd)) return "Blocked dates are invalid.";
  if (!Number.isInteger(s.min_notice_minutes) || s.min_notice_minutes < 0 || s.min_notice_minutes > MAX_NOTICE_MINUTES)
    return "Minimum notice must be between 0 minutes and 30 days.";
  if (s.meeting_link && !isMeetingLink(s.meeting_link)) return "The meeting link must be a secure https:// address.";
  return null;
}

const dtf = new Intl.DateTimeFormat("en-US", {
  timeZone: BOOKING_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
function offsetMs(utcMs: number): number {
  const p = Object.fromEntries(dtf.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(utcMs / 1000) * 1000 - 0;
}
/** Eastern wall-clock date + HH:MM to the exact UTC instant (DST-safe). */
export function easternToUtc(ymd: string, hhmm: string): Date {
  const [y, mo, d] = ymd.split("-").map(Number);
  const wall = Date.UTC(y, mo - 1, d, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3, 5)));
  let utc = wall - offsetMs(wall);
  utc = wall - offsetMs(utc);
  return new Date(utc);
}
export function easternYmd(d: Date): string {
  const p = Object.fromEntries(dtf.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const weekdayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
export function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Open 30-minute slots (ISO UTC) on one Eastern calendar day. Booked, blocked, past and too-soon times are removed. */
export function slotsForDay(s: BookingSettings, ymd: string, booked: readonly string[] = [], now = new Date()): string[] {
  if (!isYmd(ymd) || s.blocked_dates.includes(ymd)) return [];
  const taken = new Set(booked.map((b) => new Date(b).toISOString()));
  const earliest = now.getTime() + s.min_notice_minutes * 60_000;
  const out: string[] = [];
  for (const r of s.weekly_hours[String(weekdayOf(ymd))] ?? []) {
    for (let m = toMin(r.start); m + SLOT_MINUTES <= toMin(r.end); m += SLOT_MINUTES) {
      const at = easternToUtc(ymd, fromMin(m));
      if (at.getTime() < earliest) continue;
      const iso = at.toISOString();
      if (!taken.has(iso)) out.push(iso);
    }
  }
  return out;
}
/** Map of available Eastern dates to their open slots, for the calendar. */
export function availability(s: BookingSettings, from: string, to: string, booked: readonly string[] = [], now = new Date()): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (let d = from, i = 0; d <= to && i <= MAX_WINDOW_DAYS; d = addDays(d, 1), i++) {
    const slots = slotsForDay(s, d, booked, now);
    if (slots.length) out[d] = slots;
  }
  return out;
}

/** "Tue, Jan 5, 2027 at 2:30 PM ET" — the one fixed format used in emails and pages. */
export function formatSlot(iso: string): string {
  const d = new Date(iso);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: BOOKING_TZ, ...o }).format(d);
  return `${f({ weekday: "short" })}, ${f({ month: "short" })} ${f({ day: "numeric" })}, ${f({ year: "numeric" })} at ${f({ hour: "numeric", minute: "2-digit", hour12: true })} ET`;
}
export const SLOT_TEXT = /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}, \d{4} at \d{1,2}:\d{2} (?:AM|PM) ET$/;
