import { describe, expect, it, vi } from "vitest";
import {
  calculateBusinessDueAt,
  DEFAULT_BUSINESS_HOURS,
  DEFAULT_FEDERAL_HOLIDAYS,
  formatTicketDue,
  formatTicketNumber,
  isTicketOverdue,
  validateBusinessHours,
  validateFederalHolidays,
} from "@/lib/support-sla";
import { renderEmail } from "@/lib/email-templates";
import { queueOverdueSupportReminders } from "@/backend/fns/daily-jobs.server";

describe("support ticket SLA business hours (Mon-Fri 9 AM-6 PM US Eastern, excl. US federal holidays)", () => {
  it("adds 4 business hours for Urgent within the same business day", () => {
    // Mon Dec 7, 2026 10:00 AM EST (15:00 UTC) -> 2:00 PM EST (19:00 UTC)
    const due = calculateBusinessDueAt("2026-12-07T15:00:00Z", "urgent");
    expect(due.toISOString()).toBe("2026-12-07T19:00:00.000Z");
  });

  it("carries Urgent 4 business hours across end-of-day into the next morning", () => {
    // Mon Dec 7, 2026 4:00 PM EST (21:00 UTC) -> 2h Mon + 2h Tue = Tue Dec 8 11:00 AM EST (16:00 UTC)
    const due = calculateBusinessDueAt("2026-12-07T21:00:00Z", "urgent");
    expect(due.toISOString()).toBe("2026-12-08T16:00:00.000Z");
  });

  it("starts weekend Urgent tickets on Monday 9:00 AM ET", () => {
    // Sat Dec 5, 2026 11:00 AM EST (16:00 UTC) -> Mon Dec 7 1:00 PM EST (18:00 UTC)
    const due = calculateBusinessDueAt("2026-12-05T16:00:00Z", "urgent");
    expect(due.toISOString()).toBe("2026-12-07T18:00:00.000Z");
  });

  it("skips US federal holidays (Thanksgiving 2026-11-26) for High (1 business day)", () => {
    // Wed Nov 25, 2026 10:00 AM EST (15:00 UTC) + 1 business day skips Thu Nov 26 -> Fri Nov 27 10:00 AM EST
    const due = calculateBusinessDueAt("2026-11-25T15:00:00Z", "high");
    expect(due.toISOString()).toBe("2026-11-27T15:00:00.000Z");
  });

  it("calculates Normal (3 business days) and Low (5 business days) skipping weekends", () => {
    // Thu Dec 3, 2026 11:00 AM EST (16:00 UTC) + 3 business days -> Tue Dec 8, 2026 11:00 AM EST
    expect(calculateBusinessDueAt("2026-12-03T16:00:00Z", "normal").toISOString()).toBe(
      "2026-12-08T16:00:00.000Z",
    );
    // Mon Dec 7, 2026 11:00 AM EST (16:00 UTC) + 5 business days -> Mon Dec 14, 2026 11:00 AM EST
    expect(calculateBusinessDueAt("2026-12-07T16:00:00Z", "low").toISOString()).toBe(
      "2026-12-14T16:00:00.000Z",
    );
  });

  it("handles Daylight Saving Time in America/New_York", () => {
    // Summer EDT (UTC-4): Mon Jul 6, 2026 10:00 AM EDT (14:00 UTC) + 4h = 2:00 PM EDT (18:00 UTC)
    const due = calculateBusinessDueAt("2026-07-06T14:00:00Z", "urgent");
    expect(due.toISOString()).toBe("2026-07-06T18:00:00.000Z");
  });

  it("validates custom admin business hours and holiday lists", () => {
    expect(validateBusinessHours(DEFAULT_BUSINESS_HOURS)).toEqual(DEFAULT_BUSINESS_HOURS);
    expect(validateBusinessHours({ ...DEFAULT_BUSINESS_HOURS, end_hour: 8 })).toBeNull();
    expect(validateBusinessHours({ ...DEFAULT_BUSINESS_HOURS, days: [] })).toBeNull();
    expect(validateFederalHolidays(DEFAULT_FEDERAL_HOLIDAYS)).toHaveLength(
      DEFAULT_FEDERAL_HOLIDAYS.length,
    );
    expect(validateFederalHolidays(["not-a-date"])).toBeNull();
  });
});

describe("support ticket overdue flag and PHI-free reminder email", () => {
  it("marks only open and in_progress tickets past due_at as overdue", () => {
    const now = new Date("2026-12-07T18:00:00Z");
    const past = "2026-12-07T17:00:00Z";
    const future = "2026-12-07T19:00:00Z";
    expect(isTicketOverdue({ status: "open", due_at: past }, now)).toBe(true);
    expect(isTicketOverdue({ status: "in_progress", due_at: past }, now)).toBe(true);
    expect(isTicketOverdue({ status: "waiting_on_client", due_at: past }, now)).toBe(false);
    expect(isTicketOverdue({ status: "resolved", due_at: past }, now)).toBe(false);
    expect(isTicketOverdue({ status: "closed", due_at: past }, now)).toBe(false);
    expect(isTicketOverdue({ status: "open", due_at: future }, now)).toBe(false);
    expect(formatTicketNumber(1004)).toBe("TKT-1004");
  });

  it("renders reminder email with only ticket number, subject and due time, and strips PHI-like subjects", () => {
    const due = formatTicketDue("2026-12-07T19:00:00Z", "America/New_York");
    const mail = renderEmail(
      "support_ticket_overdue",
      {
        ticket_number: "TKT-1004",
        ticket_subject: "Question about upload checklist",
        due_at: due,
        message: "MUST_NOT_APPEAR_BODY",
        practice: "MUST_NOT_APPEAR_PRACTICE",
      },
      "https://revcontrolai.com",
    );
    expect(mail.subject).toBe("TKT-1004 is overdue");
    expect(mail.text).toContain("TKT-1004");
    expect(mail.text).toContain("Question about upload checklist");
    expect(mail.text).toContain(due);
    expect(mail.text).not.toContain("MUST_NOT_APPEAR_BODY");
    expect(mail.text).not.toContain("MUST_NOT_APPEAR_PRACTICE");

    const phiMail = renderEmail(
      "support_ticket_overdue",
      {
        ticket_number: "TKT-1005",
        ticket_subject: "Patient DOB 01/02/1980 SSN 123-45-6789",
        due_at: due,
      },
      "https://revcontrolai.com",
    );
    expect(phiMail.text).toContain("TKT-1005");
    expect(phiMail.text).not.toContain("123-45-6789");
    expect(phiMail.text).not.toContain("01/02/1980");
  });

  it("queues overdue reminders and stamps reminded only after queue_email succeeds", async () => {
    const rpcCalls: { fn: string; args: unknown }[] = [];
    const db = {
      rpc: vi.fn(async (fn: string, args?: unknown) => {
        rpcCalls.push({ fn, args });
        if (fn === "support_overdue_for_reminder") {
          return {
            data: [
              {
                id: "11111111-1111-4111-8111-111111111111",
                org_id: "22222222-2222-4222-8222-222222222222",
                ticket_number: 1007,
                subject: "Billing question",
                due_at: "2026-12-07T19:00:00Z",
                recipient_email: "revlensucontrolbilling+owner@gmail.com",
                timezone: "America/New_York",
              },
            ],
            error: null,
          };
        }
        return { data: null, error: null };
      }),
    };
    const res = await queueOverdueSupportReminders(db as never);
    expect(res).toEqual({ checked: 1, queued: 1 });
    expect(rpcCalls.map((c) => c.fn)).toEqual([
      "support_overdue_for_reminder",
      "queue_email",
      "support_mark_overdue_reminded",
    ]);
    expect(rpcCalls[1]?.args).toMatchObject({
      p_template: "support_ticket_overdue",
      p_to: "revlensucontrolbilling+owner@gmail.com",
      p_data: {
        ticket_number: "TKT-1007",
        ticket_subject: "Billing question",
      },
    });
  });
});