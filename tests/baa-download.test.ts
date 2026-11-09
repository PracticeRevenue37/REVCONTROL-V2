import { beforeEach, describe, expect, it, vi } from "vitest";
const fixtures = {
  auth: vi.fn(),
  pdf: vi.fn(),
  getBucket: vi.fn(),
  upload: vi.fn(),
  sign: vi.fn(),
  log: vi.fn(),
  rpc: vi.fn(),
  getUser: vi.fn(),
};
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: fixtures.auth,
}));
vi.mock("../src/backend/fns/email-delivery.server", () => ({ baaPdf: fixtures.pdf }));
vi.mock("../src/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    storage: {
      getBucket: fixtures.getBucket,
      from: () => ({ upload: fixtures.upload, createSignedUrl: fixtures.sign }),
    },
    from: () => ({ insert: fixtures.log }),
    rpc: fixtures.rpc,
    auth: { admin: { getUserById: fixtures.getUser } },
  },
}));
const { baaRecipients, handleBaaDownload } = await import("../src/backend/fns/baa-download.server");

const orgId = "11111111-1111-4111-8111-111111111111";
const agreementId = "22222222-2222-4222-8222-222222222222";
const equal = vi.fn();
const stepUp = vi.fn();
const lookup = vi.fn();
const request = (extra: Record<string, unknown> = {}) =>
  new Request("https://example.test/api/public/fn/baa-download", {
    method: "POST",
    body: JSON.stringify({ agreement_id: agreementId, ...extra }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  stepUp.mockResolvedValue({ error: null });
  lookup.mockImplementation((table: string) =>
    table === "baa_agreements"
      ? {
          data: {
            id: agreementId,
            org_id: orgId,
            signer_id: "synthetic-signer",
            signer_name: "Patient, Test 0115",
            baa_version: "1",
            signed_at: "2026-10-13",
          },
          error: null,
        }
      : { data: { name: "Synthetic practice" }, error: null },
  );
  fixtures.rpc.mockResolvedValue({ data: "owner@example.test", error: null });
  fixtures.getUser.mockResolvedValue({ data: { user: { email: "signer@example.test" } } });
  const db = {
    rpc: stepUp,
    from: (table: string) => {
      const chain = {
        select: () => chain,
        order: () => chain,
        limit: () => chain,
        eq: (key: string, value: string) => {
          equal(key, value);
          return chain;
        },
        maybeSingle: async () => lookup(table),
      };
      return chain;
    },
  };
  fixtures.auth.mockResolvedValue({
    db,
    user: { id: "synthetic-owner" },
    ctx: { org_id: orgId, role: "practice_owner" },
  });
  fixtures.pdf.mockResolvedValue(btoa("%PDF-synthetic"));
  fixtures.getBucket.mockResolvedValue({ data: { public: false }, error: null });
  fixtures.upload.mockResolvedValue({ error: null });
  fixtures.log.mockResolvedValue({ error: null });
  fixtures.sign.mockResolvedValue({
    data: { signedUrl: "https://example.test/signed-synthetic" },
    error: null,
  });
});
describe("signed BAA portal download", () => {
  it("requires a valid login before any storage access", async () => {
    fixtures.auth.mockResolvedValue(null);
    expect((await handleBaaDownload(request())).status).toBe(401);
    expect(fixtures.upload).not.toHaveBeenCalled();
  });
  it("requires fresh step-up before producing a PDF", async () => {
    stepUp.mockResolvedValue({ error: { code: "42501" } });
    expect((await handleBaaDownload(request())).status).toBe(403);
    expect(fixtures.pdf).not.toHaveBeenCalled();
  });
  it("cannot download an agreement absent from the current organization", async () => {
    lookup.mockResolvedValue({ data: null, error: null });
    const res = await handleBaaDownload(request());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Access removed" });
    expect(equal).toHaveBeenCalledWith("org_id", orgId);
    expect(fixtures.upload).not.toHaveBeenCalled();
  });
  it("refuses a public bucket", async () => {
    fixtures.getBucket.mockResolvedValue({ data: { public: true }, error: null });
    expect((await handleBaaDownload(request())).status).toBe(503);
    expect(fixtures.sign).not.toHaveBeenCalled();
  });
  it("returns a 60-second link after the live check and logs only identifiers", async () => {
    const response = await handleBaaDownload(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      url: "https://example.test/signed-synthetic",
      expires_in: 60,
    });
    expect(fixtures.sign).toHaveBeenCalledWith(`${orgId}/baa/${agreementId}.pdf`, 60, {
      download: "Signed-BAA.pdf",
    });
    expect(fixtures.log).toHaveBeenCalledWith({
      actor_id: "synthetic-owner",
      org_id: orgId,
      action: "download_baa",
      entity: "baa_agreements",
      entity_id: agreementId,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
  it("does not issue a signed URL when audit logging fails", async () => {
    fixtures.log.mockResolvedValue({ error: { code: "SYNTHETIC_FAILURE" } });
    expect((await handleBaaDownload(request())).status).toBe(503);
    expect(fixtures.sign).not.toHaveBeenCalled();
  });
  it("refuses a user whose owner role was removed, immediately", async () => {
    fixtures.auth.mockResolvedValue({
      db: {},
      user: { id: "m" },
      ctx: { org_id: orgId, role: "practice_member" },
    });
    const res = await handleBaaDownload(request());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Access removed" });
  });
  it("stores the signed PDF in the private org folder on signing, logs it, and queues the signer copy", async () => {
    const response = await handleBaaDownload(request({ action: "store" }));
    expect(response.status).toBe(200);
    expect(stepUp).not.toHaveBeenCalled();
    expect(fixtures.upload).toHaveBeenCalledWith(
      `${orgId}/baa/${agreementId}.pdf`,
      expect.any(Uint8Array),
      { contentType: "application/pdf", upsert: true },
    );
    expect(fixtures.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "store_baa_pdf", entity_id: agreementId }),
    );
    expect(fixtures.rpc).toHaveBeenCalledWith(
      "queue_email",
      expect.objectContaining({
        p_template: "baa_signed",
        p_to: "signer@example.test",
        p_dedupe: `baa:${agreementId}:signer`,
      }),
    );
    expect(fixtures.sign).not.toHaveBeenCalled();
  });
  it("does not queue a second BAA email when the signer is the owner", async () => {
    fixtures.getUser.mockResolvedValue({ data: { user: { email: "Owner@Example.test" } } });
    await handleBaaDownload(request({ action: "store" }));
    expect(fixtures.rpc).not.toHaveBeenCalledWith("queue_email", expect.anything());
  });
  it("lists each BAA recipient once", () => {
    expect(baaRecipients("a@x.test", "A@x.test ")).toEqual(["a@x.test"]);
    expect(baaRecipients("a@x.test", "b@x.test")).toEqual(["a@x.test", "b@x.test"]);
  });
});
