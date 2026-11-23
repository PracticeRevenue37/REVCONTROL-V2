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
  const download = vi.fn().mockResolvedValue(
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
describe("BAA confirmation uses only an authenticated in-app download", () => {
  it.each([{}, { noId: true }, { fileError: true }, { noHash: true }, { publicBucket: true }])("never sends or reads an attachment for %j", async options => {
    const f = fixture(options);
    expect((await run(f)).sent).toBe(1);
    const message = provider.deliver.mock.calls[0]?.[0];
    expect(message?.attachments).toBeUndefined();
    expect(message?.template).toBe("baa_signed");
    expect(message?.html).toContain("https://revcontrolai.com/app/baa");
    expect(f.download).not.toHaveBeenCalled();
    expect(f.equal).not.toHaveBeenCalledWith("baa_agreements", expect.anything(), expect.anything());
    expect(provider.baaPdf).not.toHaveBeenCalled();
  });
});
