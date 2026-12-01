export type TicketCategory =
  | "general"
  | "upload"
  | "report"
  | "billing"
  | "account"
  | "technical";

export type TicketPriority = "urgent" | "high" | "normal" | "low";

export type TicketStatus =
  | "open"
  | "in_progress"
  | "waiting_on_client"
  | "resolved"
  | "closed";

export interface BusinessHoursConfig {
  timezone: string;
  /** ISO weekday numbers: 1 = Monday .. 7 = Sunday. */
  days: number[];
  start_hour: number;
  start_minute: number;
  end_hour: number;
  end_minute: number;
}

export const TICKET_CATEGORIES: Record<TicketCategory, string> = {
  general: "General question",
  upload: "Uploads & files",
  report: "Audit report",
  billing: "Billing & plans",
  account: "Account & access",
  technical: "Technical issue",
};

export const TICKET_PRIORITIES: Record<
  TicketPriority,
  {
    label: string;
    targetLabel: string;
    businessHours?: number;
    businessDays?: number;
    tone: "red" | "amber" | "blue" | "gray";
  }
> = {
  urgent: { label: "Urgent", targetLabel: "4 business hours", businessHours: 4, tone: "red" },
  high: { label: "High", targetLabel: "1 business day", businessDays: 1, tone: "amber" },
  normal: { label: "Normal", targetLabel: "3 business days", businessDays: 3, tone: "blue" },
  low: { label: "Low", targetLabel: "5 business days", businessDays: 5, tone: "gray" },
};

export const TICKET_STATUSES: Record<
  TicketStatus,
  { label: string; tone: "amber" | "blue" | "gray" | "green" }
> = {
  open: { label: "Open", tone: "amber" },
  in_progress: { label: "In progress", tone: "blue" },
  waiting_on_client: { label: "Waiting on client", tone: "gray" },
  resolved: { label: "Resolved", tone: "green" },
  closed: { label: "Closed", tone: "gray" },
};

export const DEFAULT_BUSINESS_HOURS: BusinessHoursConfig = {
  timezone: "America/New_York",
  days: [1, 2, 3, 4, 5],
  start_hour: 9,
  start_minute: 0,
  end_hour: 18,
  end_minute: 0,
};

export const DEFAULT_FEDERAL_HOLIDAYS: string[] = [
  "2026-01-01",
  "2026-01-19",
  "2026-02-16",
  "2026-05-25",
  "2026-06-19",
  "2026-07-03",
  "2026-09-07",
  "2026-10-12",
  "2026-11-11",
  "2026-11-26",
  "2026-12-25",
  "2027-01-01",
  "2027-01-18",
  "2027-02-15",
  "2027-05-31",
  "2027-06-18",
  "2027-07-05",
  "2027-09-06",
  "2027-10-11",
  "2027-11-11",
  "2027-11-25",
  "2027-12-24",
];

export function formatTicketNumber(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return "";
  return `TKT-${Math.trunc(n)}`;
}

export function normalizeTicketStatus(status: string | null | undefined): TicketStatus {
  if (status === "answered") return "waiting_on_client";
  if (status && status in TICKET_STATUSES) return status as TicketStatus;
  return "open";
}

export function isTicketOverdue(
  ticket: { status?: string | null; due_at?: string | null },
  now: Date = new Date(),
): boolean {
  const status = normalizeTicketStatus(ticket.status);
  if (status !== "open" && status !== "in_progress") return false;
  if (!ticket.due_at) return false;
  const dueMs = Date.parse(ticket.due_at);
  return Number.isFinite(dueMs) && dueMs < now.getTime();
}

export function formatTicketDue(
  iso: string | null | undefined,
  timezone = DEFAULT_BUSINESS_HOURS.timezone,
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const rawHour = Number(get("hour"));
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: WEEKDAY_MAP[get("weekday")] ?? 1,
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(get("minute")),
    second: Number(get("second")),
  };
}

function isoDateKey(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function nextCalendarDate(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
}

function isoWeekday(y: number, m: number, d: number): number {
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

/** Converts a wall-clock date/time in an IANA timezone to the matching UTC Date (DST-safe). */
function zonedLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = targetUtc;
  for (let i = 0; i < 3; i++) {
    const p = localParts(new Date(guess), timeZone);
    const seenUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const diff = targetUtc - seenUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** Computes SLA due timestamp using configured business hours and US federal holidays. */
export function calculateBusinessDueAt(
  from: Date | string,
  priority: TicketPriority,
  config: BusinessHoursConfig = DEFAULT_BUSINESS_HOURS,
  holidays: readonly string[] = DEFAULT_FEDERAL_HOLIDAYS,
): Date {
  const start = typeof from === "string" ? new Date(from) : new Date(from.getTime());
  const startMin = config.start_hour * 60 + config.start_minute;
  const endMin = config.end_hour * 60 + config.end_minute;
  const dailyMinutes = Math.max(60, endMin - startMin);
  const spec = TICKET_PRIORITIES[priority] ?? TICKET_PRIORITIES.normal;
  let remaining =
    spec.businessHours != null
      ? spec.businessHours * 60
      : (spec.businessDays ?? 3) * dailyMinutes;

  const workdays = new Set(config.days.length > 0 ? config.days : [1, 2, 3, 4, 5]);
  const holidaySet = new Set(holidays);
  const local = localParts(start, config.timezone);
  let { year, month, day } = local;
  let curMin = local.hour * 60 + local.minute + (local.second > 0 ? 1 : 0);

  for (let guard = 0; guard < 120; guard++) {
    const wd = isoWeekday(year, month, day);
    const isWorkday = workdays.has(wd) && !holidaySet.has(isoDateKey(year, month, day));
    if (!isWorkday || curMin >= endMin) {
      ({ year, month, day } = nextCalendarDate(year, month, day));
      curMin = startMin;
      continue;
    }
    if (curMin < startMin) curMin = startMin;
    const avail = endMin - curMin;
    if (remaining <= avail) {
      const endTotal = curMin + remaining;
      return zonedLocalToUtc(
        year,
        month,
        day,
        Math.floor(endTotal / 60),
        endTotal % 60,
        config.timezone,
      );
    }
    remaining -= avail;
    ({ year, month, day } = nextCalendarDate(year, month, day));
    curMin = startMin;
  }
  return zonedLocalToUtc(year, month, day, config.end_hour, config.end_minute, config.timezone);
}

export function validateBusinessHours(raw: unknown): BusinessHoursConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const timezone = typeof r.timezone === "string" ? r.timezone.trim() : "";
  if (!timezone) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
  } catch {
    return null;
  }
  const days = Array.isArray(r.days)
    ? [...new Set(r.days.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7))].sort(
        (a, b) => a - b,
      )
    : [];
  if (days.length === 0) return null;
  const sh = Number(r.start_hour);
  const sm = Number(r.start_minute ?? 0);
  const eh = Number(r.end_hour);
  const em = Number(r.end_minute ?? 0);
  if (
    !Number.isInteger(sh) ||
    !Number.isInteger(sm) ||
    !Number.isInteger(eh) ||
    !Number.isInteger(em) ||
    sh < 0 ||
    sh > 23 ||
    eh < 0 ||
    eh > 23 ||
    sm < 0 ||
    sm > 59 ||
    em < 0 ||
    em > 59 ||
    eh * 60 + em <= sh * 60 + sm
  )
    return null;
  return { timezone, days, start_hour: sh, start_minute: sm, end_hour: eh, end_minute: em };
}

export function validateFederalHolidays(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.trim())) return null;
    out.push(item.trim());
  }
  return [...new Set(out)].sort();
}