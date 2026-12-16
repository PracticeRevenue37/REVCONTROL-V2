import { beforeEach, describe, expect, it, vi } from "vitest";
const provider = vi.hoisted(() => ({ deliver: vi.fn() }));
vi.mock("@/backend/fns/email-delivery.server", () => ({
  deliver: provider.deliver,
  providerConfigured: () => true,
  emailProvider: () => "resend",
}));
import { processOutbox, render } from "@/backend/fns/send-email.server";
beforeEach(() => {
  vi.clearAllMocks();
  provider.deliver.mockResolvedValue({ ok: true });
});
function fixture(
  template: string,
  options: {
    confirmed?: boolean;
    userError?: boolean;
    count?: number | null;
    fileError?: boolean;
    rowError?: boolean;
    claimed?: boolean;
  } = {},
) {
  const update = vi.fn(async () => ({ error: null }));
  const filters = vi.fn();
  const row = {
    id: 1,
    org_id: "synthetic-org",
    template,
    attempts: 0,
    data: template === "call_request_team" ? { name: "Synthetic Caller", practice: "Synthetic Practice", email: "caller@example.test", phone: "+1 202 555 0123", day: "2099-12-01", start: "09:00", end: "10:00", timezone: "America/New_York", topic: "pricing" } : {},
    to_email: "synthetic@example.test",
    dedupe_key: template === "call_request_team" ? "call-team:synthetic" : "welcome:11111111-1111-4111-8111-111111111111",
  };
  const db = {
    rpc: async () => ({ data: options.claimed ?? null }),
    auth: {
      admin: {
        getUserById: vi.fn(async () => ({
          error: options.userError ? {} : null,
          data: { user: { email_confirmed_at: options.confirmed ? "2026-11-13T12:00:00Z" : null } },
        })),
      },
    },
    from: (table: string) => {
      const q = {
        select: () => q,
        in: () => q,
        lt: () => q,
        or: (v: string) => {
          filters(v);
          return q;
        },
        order: () => q,
        eq: () => q,
        update: (v: unknown) => ({ eq: () => update(v) }),
        limit: async () => ({ data: [row], error: options.rowError ? {} : null }),
        then: (resolve: (v: unknown) => void) =>
          resolve({
            count: options.count === undefined ? 0 : options.count,
            error: options.fileError ? {} : null,
          }),
      };
      if (table === "files") return q;
      return q;
    },
  };
  return { db: db as never, update, filters };
}
async function run(f: ReturnType<typeof fixture>) {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    return await processOutbox(f.db);
  } finally {
    log.mockRestore();
  }
}
describe("transactional eligibility at dispatch", () => {
  it("booking passes its stable outbox key to the shared delivery path", async () => {
    expect((await run(fixture("call_request_team", { claimed: true }))).sent).toBe(1);
    expect(provider.deliver).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: "call_request_team:call-team:synthetic" }));
    expect(provider.deliver.mock.calls[0]?.[0].to).toBe("info@revcontrolai.com");
  });
  it("booking does not send without its atomic lease", async () => {
    await run(fixture("call_request_team", { claimed: false }));
    expect(provider.deliver).not.toHaveBeenCalled();
  });
  it("uncertain booking delivery remains retryable with the same outbox key", async () => {
    provider.deliver.mockResolvedValueOnce({ ok: false, code: "PROVIDER_UNAVAILABLE" });
    const f = fixture("call_request_team", { claimed: true });
    expect((await run(f)).failed).toBe(1);
    expect(f.update).toHaveBeenCalledWith({ status: "failed", attempts: 1, error: "PROVIDER_UNAVAILABLE" });
    expect((await run(f)).sent).toBe(1);
    expect(provider.deliver.mock.calls.map(([mail]) => mail.idempotencyKey)).toEqual(["call_request_team:call-team:synthetic", "call_request_team:call-team:synthetic"]);
  });
  it("reports an outbox read failure rather than claiming an empty successful dispatch", async () => {
    await expect(run(fixture("report_ready", { rowError: true }))).rejects.toThrow(
      "EMAIL_OUTBOX_READ_FAILED",
    );
    expect(provider.deliver).not.toHaveBeenCalled();
  });
  it.each(["admin_alert", "admin_new_signup", "admin_monitoring_review"])("%s goes only to the company team inbox", async template => {
    await run(fixture(template));
    expect(provider.deliver.mock.calls[0]?.[0].to).toBe("info@revcontrolai.com");
  });
  it("holds welcome without consuming an attempt until confirmation", async () => {
    const f = fixture("welcome");
    await run(f);
    expect(provider.deliver).not.toHaveBeenCalled();
    expect(f.update).not.toHaveBeenCalled();
  });
  it("sends welcome after confirmation", async () => {
    const f = fixture("welcome", { confirmed: true });
    expect((await run(f)).sent).toBe(1);
    expect(provider.deliver).toHaveBeenCalledOnce();
  });
  it("fails closed if confirmation cannot be read", async () => {
    expect((await run(fixture("welcome", { userError: true }))).failed).toBe(1);
    expect(provider.deliver).not.toHaveBeenCalled();
  });
  it("skips an already queued reminder when an upload has arrived", async () => {
    const f = fixture("reminder_upload", { count: 1 });
    expect((await run(f)).skipped).toBe(1);
    expect(provider.deliver).not.toHaveBeenCalled();
    expect(f.update).toHaveBeenCalledWith({ status: "skipped", error: "REMINDER_UPLOAD_RECEIVED" });
  });
  it.each([{ fileError: true }, { count: null }])(
    "does not send when upload eligibility is unknown %j",
    async (options) => {
      expect((await run(fixture("reminder_upload", options))).failed).toBe(1);
      expect(provider.deliver).not.toHaveBeenCalled();
    },
  );
  it("sends a due reminder with no uploads and filters out future send_after rows", async () => {
    const f = fixture("reminder_upload");
    expect((await run(f)).sent).toBe(1);
    expect(f.filters).toHaveBeenCalledWith(
      expect.stringMatching(/^send_after.is.null,send_after.lte\./),
    );
  });
  it("preserves actual grouped numeric upload counts in server rendering", () => {
    const mail = render(
      {
        id: 1,
        to_email: "synthetic@example.test",
        attempts: 0,
        template: "upload_problem",
        data: { count: "12", total: "15", follow_up: "true", file_label: "Patient, Test 999" },
      },
      "https://example.test",
    );
    expect(mail.subject).not.toContain("12");
    expect(mail.text).not.toContain("15");
    expect(mail.text).not.toContain("Patient, Test 999");
  });
});

describe("booking email phone at dispatch", () => {
  it("reads the phone from the booking row and never from queued data", async () => {
    const bookingId = "22222222-2222-4222-8222-222222222222";
    const row = {
      id: 7, org_id: "synthetic-org", to_email: "synthetic@example.test", template: "call_booked_practice", attempts: 0,
      dedupe_key: `call-booked-practice:${bookingId}`,
      data: { booking_when: "Tue, Jan 5, 2027 at 2:30 PM ET", booking_practice: "Synthetic Practice", booking_link: "", booking_phone: "Patient Jane Doe" },
    };
    const lookups: string[] = [];
    const db = {
      rpc: async () => ({ data: null }),
      from: (table: string) => {
        const q: Record<string, unknown> = {
          select: () => q, in: () => q, lt: () => q, or: () => q, order: () => q,
          eq: (col: string, v: string) => { if (table === "call_requests") lookups.push(`${col}=${v}`); return q; },
          maybeSingle: async () => ({ data: { phone: "+1 631 652 3106" }, error: null }),
          update: () => ({ eq: async () => ({ error: null }) }),
          limit: async () => ({ data: table === "email_outbox" ? [row] : [], error: null }),
        };
        return q;
      },
    };
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      expect((await processOutbox(db as never)).sent).toBe(1);
    } finally {
      log.mockRestore();
    }
    expect(lookups).toEqual([`id=${bookingId}`]);
    const mail = provider.deliver.mock.calls[0]?.[0];
    expect(mail.templateData.booking_phone).toBe("+1 631 652 3106");
    expect(mail.text).toContain("Our team will call you at +1 631 652 3106.");
    expect(mail.text).not.toContain("Jane Doe");
  });
});
