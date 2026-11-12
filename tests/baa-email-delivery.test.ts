import { beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { pdfHash } from "../src/backend/fns/baa-pdf.server";
const provider = vi.hoisted(() => ({ deliver: vi.fn(), baaPdf: vi.fn(), alert: vi.fn() }));
vi.mock("../src/backend/fns/email-delivery.server", () => ({
  deliver: provider.deliver,
  providerConfigured: () => true,
  emailProvider: () => "resend",
  baaPdf: provider.baaPdf,
}));
vi.mock("../src/backend/fns/_shared/alerts.server", () => ({ sendAlert: provider.alert }));
import { processOutbox } from "../src/backend/fns/send-email.server";
const org = "11111111-1111-4111-8111-111111111111";
const agreement = "22222222-2222-4222-8222-222222222222";
let bytes: Uint8Array, hash: string;
beforeEach(async () => {
  vi.clearAllMocks();
  provider.deliver.mockResolvedValue({ ok: true });
  provider.alert.mockResolvedValue("sent");
  const pdf = await PDFDocument.create();
  pdf.addPage();
  bytes = await pdf.save();
  hash = await pdfHash(bytes);
});
function fixture(options: Record<string, unknown> = {}) {
  const updates = vi.fn().mockResolvedValue({ error: null });
  const equal = vi.fn();
  const download = vi
    .fn()
    .mockResolvedValue(
      options.fileError
        ? { error: { code: "synthetic" } }
        : {
            data: new Blob([Uint8Array.from((options.bytes as Uint8Array) ?? bytes)]),
            error: null,
          },
    );
  const row = {
    id: 1,
    org_id: org,
    to_email: "synthetic@example.test",
    attempts: 0,
    template: options.template ?? "baa_signed",
    data: options.noId ? {} : { agreement_id: options.id ?? agreement },
  };
  const from = (table: string) => {
    const q = {
      select: () => q,
      in: () => q,
      lt: () => q,
      or: () => q,
      order: () => q,
      eq: (k: string, v: unknown) => {
        equal(table, k, v);
        return q;
      },
      update: (v: unknown) => ({ eq: async () => updates(v) }),
      limit: async () => ({ data: [row] }),
      maybeSingle: async () =>
        table === "baa_agreements"
          ? {
              data: options.missingAgreement
                ? null
                : {
                    id: options.returnedId ?? agreement,
                    signed_at: "2026-11-12",
                    pdf_path: options.noPath
                      ? null
                      : (options.path ?? `${org}/baa/${agreement}.pdf`),
                  },
              error: options.readError ? { code: "synthetic" } : null,
            }
          : { data: { pdf_sha256: options.noHash ? null : (options.hash ?? hash) }, error: null },
    };
    return q;
  };
  return {
    updates,
    equal,
    download,
    db: {
      from,
      rpc: async () => ({ data: null }),
      storage: {
        getBucket: async () => ({ data: { public: options.publicBucket ?? false } }),
        from: () => ({ download }),
      },
    },
  };
}
async function run(f: ReturnType<typeof fixture>) {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    return await processOutbox(f.db as never);
  } finally {
    log.mockRestore();
  }
}
describe("exact stored BAA attachment", () => {
  it("sends only the queued agreement's stored bytes matching its hash, without rendering", async () => {
    const f = fixture();
    expect((await run(f)).sent).toBe(1);
    const message = provider.deliver.mock.calls[0]?.[0];
    const encoded = message.attachments[0].contentBase64;
    expect(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))).toEqual(bytes);
    expect(f.equal).toHaveBeenCalledWith("baa_agreements", "org_id", org);
    expect(f.equal).toHaveBeenCalledWith("baa_agreements", "id", agreement);
    expect(f.download).toHaveBeenCalledWith(`${org}/baa/${agreement}.pdf`);
    expect(provider.baaPdf).not.toHaveBeenCalled();
    expect(provider.alert).not.toHaveBeenCalled();
  });
  it.each([
    [{ noId: true }, "BAA_AGREEMENT_MISSING"],
    [{ id: "invalid" }, "BAA_AGREEMENT_MISSING"],
    [{ returnedId: "other" }, "BAA_AGREEMENT_MISSING"],
    [{ missingAgreement: true }, "BAA_AGREEMENT_MISSING"],
    [{ noPath: true }, "BAA_PDF_LOAD_FAILED"],
    [{ path: "other-org/baa/other.pdf" }, "BAA_PDF_PATH_INVALID"],
    [{ noHash: true }, "BAA_PDF_HASH_MISSING"],
    [{ fileError: true }, "BAA_PDF_LOAD_FAILED"],
    [{ bytes: new Uint8Array() }, "BAA_PDF_INVALID"],
    [{ bytes: new TextEncoder().encode("not a PDF") }, "BAA_PDF_INVALID"],
    [{ bytes: new TextEncoder().encode("%PDF-broken") }, "BAA_PDF_INVALID"],
    [{ hash: "0".repeat(64) }, "BAA_PDF_HASH_MISMATCH"],
    [{ readError: true }, "BAA_PDF_READ_FAILED"],
    [{ publicBucket: true }, "BAA_PDF_READ_FAILED"],
  ])("fails safely for %j", async (options, code) => {
    const f = fixture(options);
    expect((await run(f)).failed).toBe(1);
    expect(provider.deliver).not.toHaveBeenCalled();
    expect(f.updates).toHaveBeenCalledWith({ status: "failed", attempts: 1, error: code });
    expect(provider.alert).toHaveBeenCalledWith(
      f.db,
      "email_delivery_low",
      expect.stringContaining(code),
      "baa-pdf:1",
    );
    expect(provider.baaPdf).not.toHaveBeenCalled();
  });
  it("does not send if admin alerting itself fails", async () => {
    provider.alert.mockRejectedValue(new Error("synthetic"));
    expect((await run(fixture({ noHash: true }))).failed).toBe(1);
    expect(provider.deliver).not.toHaveBeenCalled();
  });
  it("keeps other templates unchanged without storage access", async () => {
    const f = fixture({ template: "admin_alert", noId: true });
    expect((await run(f)).sent).toBe(1);
    expect(f.download).not.toHaveBeenCalled();
    expect(provider.deliver.mock.calls[0]?.[0].attachments).toBeUndefined();
  });
});
