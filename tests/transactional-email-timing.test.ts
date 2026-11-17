import { afterEach, describe, expect, it, vi } from "vitest";
import { queueUploadReminders } from "@/backend/fns/daily-jobs.server";
import { renderEmail } from "@/lib/email-templates";

const day = 864e5;
function fixture(age: number, count: number | null = 0, failure = "") {
  const pending = new Map<string, unknown>();
  const rpc = vi.fn(async (_name: string, args: { p_dedupe: string }) => {
    if (failure === "queue") return { error: { message: "private synthetic error" } };
    pending.set(args.p_dedupe, args);
    return { error: null };
  });
  const db = {
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        lte: () => q,
        then: (resolve: (v: unknown) => void) =>
          resolve(
            table === "organizations"
              ? {
                  data: [
                    { id: "synthetic-org", created_at: new Date(Date.now() - age).toISOString() },
                  ],
                  error: failure === "orgs" ? {} : null,
                }
              : { count, error: failure === "files" ? {} : null },
          ),
      };
      return q;
    },
    rpc,
  };
  return { db: db as never, rpc, pending };
}
describe("upload reminders at 2 and 5 days", () => {
  afterEach(() => vi.useRealTimers());
  it.each([
    [2 * day - 1, null],
    [2 * day, 2],
    [5 * day - 1, 2],
    [5 * day, 5],
  ])("age %s uses milestone %s", async (age, milestone) => {
    // Fixture and reminder code each read the clock; freeze it so boundary ages stay exact.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-13T12:00:00Z"));
    const f = fixture(age);
    await queueUploadReminders(f.db);
    if (milestone == null) expect(f.rpc).not.toHaveBeenCalled();
    else
      expect(f.rpc).toHaveBeenCalledWith(
        "queue_email",
        expect.objectContaining({
          p_template: "reminder_upload",
          p_dedupe: `reminder:synthetic-org:${milestone}`,
        }),
      );
  });
  it("repeated ticks deduplicate each milestone and the 5-day tick never queues the 2-day message", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-13T12:00:00Z"));
    const f = fixture(2 * day);
    await queueUploadReminders(f.db);
    await queueUploadReminders(f.db);
    expect(f.pending.size).toBe(1);
    const late = fixture(9 * day);
    await queueUploadReminders(late.db);
    expect([...late.pending.keys()]).toEqual(["reminder:synthetic-org:5"]);
  });
  it("stops after any upload", async () => {
    const f = fixture(5 * day, 1);
    expect(await queueUploadReminders(f.db)).toBe(0);
    expect(f.rpc).not.toHaveBeenCalled();
  });
  it.each(["orgs", "files", "queue"])("fails closed on %s failure", async (failure) => {
    const f = fixture(5 * day, 0, failure);
    await expect(queueUploadReminders(f.db)).rejects.toThrow(
      failure === "orgs"
        ? "REMINDER_ORGS_READ_FAILED"
        : failure === "files"
          ? "REMINDER_FILES_READ_FAILED"
          : "REMINDER_QUEUE_FAILED",
    );
    expect(f.pending.size).toBe(0);
  });
  it("does not treat a missing count as no files", async () => {
    const f = fixture(5 * day, null);
    await expect(queueUploadReminders(f.db)).rejects.toThrow("REMINDER_FILES_READ_FAILED");
    expect(f.rpc).not.toHaveBeenCalled();
  });
});

describe("requested transactional emails discard free-form patient metadata", () => {
  it.each([
    "welcome",
    "baa_signed",
    "upload_problem",
    "report_ready",
    "tier2_report_ready",
    "sample_ready",
    "reminder_upload",
  ])("%s is private in subject, HTML and text", (template) => {
    const patient = "Patient, Test 999";
    const message = renderEmail(
      template,
      {
        practice: patient,
        name: patient,
        file_label: patient,
        inviter: patient,
        patient_name: patient,
        dob: "01/02/1980",
        member_id: "SYNTHETIC123",
        chart_text: patient,
        amount: "$123.45",
        count: "$123.45",
        total: patient,
        status: patient,
        path: "/patient/SYNTHETIC123",
      },
      "https://example.test",
    );
    for (const body of [message.subject, message.html, message.text])
      for (const forbidden of [patient, "01/02/1980", "SYNTHETIC123", "$123.45"])
        expect(body).not.toContain(forbidden);
  });
});
