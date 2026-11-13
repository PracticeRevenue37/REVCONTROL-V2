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
  } = {},
) {
  const update = vi.fn(async () => ({ error: null }));
  const filters = vi.fn();
  const row = {
    id: 1,
    org_id: "synthetic-org",
    template,
    attempts: 0,
    data: {},
    to_email: "synthetic@example.test",
    dedupe_key: "welcome:11111111-1111-4111-8111-111111111111",
  };
  const db = {
    rpc: async () => ({ data: null }),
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
  it("reports an outbox read failure rather than claiming an empty successful dispatch", async () => {
    await expect(run(fixture("report_ready", { rowError: true }))).rejects.toThrow(
      "EMAIL_OUTBOX_READ_FAILED",
    );
    expect(provider.deliver).not.toHaveBeenCalled();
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
    expect(mail.subject).toBe("More upload problems: 12 of 15 files in your upload need attention");
    expect(mail.text).not.toContain("Patient, Test 999");
  });
});
