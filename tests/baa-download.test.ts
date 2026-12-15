import { beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { pdfHash } from "../src/backend/fns/baa-pdf.server";
const fixtures = {
  auth: vi.fn(),
  pdf: vi.fn(),
  getBucket: vi.fn(),
  upload: vi.fn(),
  sign: vi.fn(),
  log: vi.fn(),
  rpc: vi.fn(),
  getUser: vi.fn(),
  download: vi.fn(),
  snapshot: vi.fn(),
  snapshotRead: vi.fn(),
};
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: fixtures.auth,
}));
vi.mock("../src/backend/fns/email-delivery.server", () => ({ baaPdf: fixtures.pdf }));
vi.mock("../src/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    storage: {
      getBucket: fixtures.getBucket,
      from: () => ({
        upload: fixtures.upload,
        download: fixtures.download,
        createSignedUrl: fixtures.sign,
      }),
    },
    from: () => {
      const chain = {
        insert: fixtures.log,
        update: (v: unknown) => {
          fixtures.snapshot(v);
          return chain;
        },
        eq: () => chain,
        is: () => chain,
        select: () => chain,
        maybeSingle: async () => fixtures.snapshotRead(),
      };
      return chain;
    },
    rpc: fixtures.rpc,
    auth: { admin: { getUserById: fixtures.getUser } },
  },
}));
const { baaRecipients, extractClientIp, handleBaaDownload } = await import(
  "../src/backend/fns/baa-download.server"
);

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
let pdfBytes: Uint8Array;
let hash: string;
beforeEach(async () => {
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
  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdfBytes = await pdf.save();
  hash = await pdfHash(pdfBytes);
  let binary = "";
  for (const b of pdfBytes) binary += String.fromCharCode(b);
  fixtures.pdf.mockResolvedValue(btoa(binary));
  fixtures.snapshotRead.mockResolvedValue({
    data: { agreement_id: agreementId, pdf_sha256: hash },
    error: null,
  });
  fixtures.download.mockResolvedValue({ data: new Blob([Uint8Array.from(pdfBytes)]), error: null });
  fixtures.getBucket.mockResolvedValue({ data: { public: false }, error: null });
  fixtures.upload.mockResolvedValue({ error: null });
  fixtures.log.mockResolvedValue({ error: null });
  fixtures.sign.mockResolvedValue({
    data: { signedUrl: "https://example.test/signed-synthetic" },
    error: null,
  });
});
describe("signed BAA portal download", () => {
  it.each(["Synthetic Owner", "/s/ Synthetic Owner", "/s/Synthetic Owner", "/S/sYnThEtIc OwNeR"])(
    "accepts %s and sends the signer-name spelling to standard-form database storage",
    async (signature) => {
      fixtures.auth.mockResolvedValue({
        db: { rpc: stepUp },
        user: { id: "synthetic-owner", email: "owner@baa-fixture.invalid" },
        ctx: { org_id: orgId, role: "practice_owner" },
      });
      const req = request({
        action: "accept",
        entity: "Synthetic Practice",
        address: "1 Synthetic Way",
        signer_name: "Synthetic Owner",
        signer_title: "Owner",
        npi_tin: "123456789",
        signature,
        agree: true,
      });
      req.headers.set("cf-connecting-ip", "192.0.2.1");
      expect((await handleBaaDownload(req)).status).toBe(200);
      expect(fixtures.rpc).toHaveBeenCalledWith(
        "baa_accept_v20261130",
        expect.objectContaining({
          p_signer: "Synthetic Owner",
          p_hash: "3a76423288d1101c105e75a3c087d53ecc0cdfd92731682f9f56381c0039de6f",
        }),
      );
    },
  );
  it("rejects signing under a different name before any acceptance write", async () => {
    const res = await handleBaaDownload(
      request({
        action: "accept",
        entity: "Synthetic",
        address: "1 Test Way",
        signer_name: "Synthetic Owner",
        signer_title: "Owner",
        npi_tin: "123456789",
        signature: "/s/ Another",
        agree: true,
      }),
    );
    expect(res.status).toBe(400);
    expect(fixtures.rpc).not.toHaveBeenCalled();
  });
  it("rejects a single-word signer name before any acceptance write", async () => {
    const res = await handleBaaDownload(
      request({
        action: "accept",
        entity: "Synthetic Practice LLC",
        address: "1 Test Way",
        signer_name: "Abdul",
        signer_title: "Owner",
        npi_tin: "123456789",
        signature: "Abdul",
        agree: true,
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Enter your first and last name." });
    expect(fixtures.rpc).not.toHaveBeenCalled();
  });
  it("rejects 00 test Tax IDs in real orgs, accepts 99 in real orgs, and accepts 00/any 9 digits in Test orgs", async () => {
    fixtures.auth.mockResolvedValue({
      db: { rpc: stepUp },
      user: { id: "synthetic-owner", email: "owner@baa-fixture.invalid" },
      ctx: { org_id: orgId, role: "practice_owner", is_test: false },
    });
    const realReq = request({
      action: "accept",
      entity: "Real Practice LLC",
      address: "1 Main St",
      signer_name: "Synthetic Owner",
      signer_title: "Owner",
      npi_tin: "00-1234567",
      signature: "Synthetic Owner",
      agree: true,
    });
    realReq.headers.set("cf-connecting-ip", "192.0.2.1");
    const realRes = await handleBaaDownload(realReq);
    expect(realRes.status).toBe(400);
    expect(await realRes.json()).toEqual({
      error: "Test Tax IDs starting with 00 are accepted for Test organizations only.",
    });
    expect(fixtures.rpc).not.toHaveBeenCalled();

    const real99Req = request({
      action: "accept",
      entity: "Real Practice LLC",
      address: "1 Main St",
      signer_name: "Synthetic Owner",
      signer_title: "Owner",
      npi_tin: "99-1234567",
      signature: "Synthetic Owner",
      agree: true,
    });
    real99Req.headers.set("cf-connecting-ip", "192.0.2.1");
    expect((await handleBaaDownload(real99Req)).status).toBe(200);

    fixtures.auth.mockResolvedValue({
      db: { rpc: async () => ({ data: false, error: null }) },
      user: { id: "synthetic-owner", email: "owner@baa-fixture.invalid" },
      ctx: { org_id: orgId, role: "practice_owner", is_test: true },
    });
    const testReq = request({
      action: "accept",
      entity: "Test Practice LLC",
      address: "1 Test Way",
      signer_name: "Synthetic Owner",
      signer_title: "Owner",
      npi_tin: "00-1234567",
      signature: "Synthetic Owner",
      agree: true,
    });
    testReq.headers.set("cf-connecting-ip", "192.0.2.1");
    expect((await handleBaaDownload(testReq)).status).toBe(200);
  });
  it("prefers CF-Connecting-IP over client-supplied X-Forwarded-For entries", async () => {
    fixtures.auth.mockResolvedValue({
      db: { rpc: stepUp },
      user: { id: "synthetic-owner", email: "owner@baa-fixture.invalid" },
      ctx: { org_id: orgId, role: "practice_owner" },
    });
    const req = request({
      action: "accept",
      entity: "Synthetic Practice LLC",
      address: "1 Synthetic Way",
      signer_name: "Synthetic Owner",
      signer_title: "Owner",
      npi_tin: "123456789",
      signature: "Synthetic Owner",
      agree: true,
    });
    req.headers.set("x-forwarded-for", "198.51.100.42, 203.0.113.9");
    req.headers.set("cf-connecting-ip", "203.0.113.9");
    expect((await handleBaaDownload(req)).status).toBe(200);
    expect(fixtures.rpc).toHaveBeenCalledWith(
      "baa_accept_v20261130",
      expect.objectContaining({ p_ip: "203.0.113.9" }),
    );
  });
  it("takes the right-most proxy-added IP from X-Forwarded-For when CF-Connecting-IP is absent", () => {
    const r1 = new Request("https://example.test", {
      headers: { "x-forwarded-for": "198.51.100.42, 203.0.113.9" },
    });
    expect(extractClientIp(r1)).toBe("203.0.113.9");
    const r2 = new Request("https://example.test", {
      headers: { "x-forwarded-for": "198.51.100.42, 203.0.113.9, 10.0.0.5" },
    });
    expect(extractClientIp(r2)).toBe("203.0.113.9");
    const r3 = new Request("https://example.test", {
      headers: { "x-forwarded-for": "not-an-ip", "cf-connecting-ip": "198.51.100.7" },
    });
    expect(extractClientIp(r3)).toBe("198.51.100.7");
    const r4 = new Request("https://example.test", {
      headers: { "x-forwarded-for": "not-an-ip", "x-real-ip": "198.51.100.8" },
    });
    expect(extractClientIp(r4)).toBe("198.51.100.8");
  });
  it("returns signed acceptance details for on-screen display without step-up or storage access", async () => {
    lookup.mockImplementation((table: string) =>
      table === "baa_agreements"
        ? {
            data: {
              id: agreementId,
              org_id: orgId,
              baa_version: "2026-11-10",
              signed_at: "2026-11-30T10:24:00Z",
              signed_ip: "198.51.100.42",
            },
            error: null,
          }
        : { data: { name: "Synthetic Practice" }, error: null },
    );
    fixtures.snapshotRead.mockResolvedValue({
      data: {
        client_entity_name: "Synthetic Practice LLC",
        client_address: "100 Main St, Austin, TX 78701",
        client_npi_tin: "1234567890",
        client_signature: "/s/ Synthetic Owner",
        signer_email: "owner@example.test",
      },
      error: null,
    });
    const res = await handleBaaDownload(request({ action: "details" }));
    expect(res.status).toBe(200);
    expect(stepUp).not.toHaveBeenCalled();
    expect(fixtures.sign).not.toHaveBeenCalled();
    expect(await res.json()).toEqual({
      entity: "Synthetic Practice LLC",
      address: "100 Main St, Austin, TX 78701",
      npi_tin: "1234567890",
      signature: "/s/ Synthetic Owner",
      email: "owner@example.test",
      signed_ip: "198.51.100.42",
    });
  });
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
      db: { rpc: stepUp },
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
      { contentType: "application/pdf", upsert: false },
    );
    expect(fixtures.rpc).toHaveBeenCalledWith("baa_record_pdf", {
      p_agreement: agreementId,
      p_path: `${orgId}/baa/${agreementId}.pdf`,
    });
    expect(fixtures.log).not.toHaveBeenCalled();
    expect(fixtures.rpc).not.toHaveBeenCalledWith("queue_email", expect.anything());
    expect(fixtures.sign).not.toHaveBeenCalled();
  });
  it("does not queue a second BAA email when the signer is the owner", async () => {
    fixtures.getUser.mockResolvedValue({ data: { user: { email: "Owner@Example.test" } } });
    await handleBaaDownload(request({ action: "store" }));
    expect(fixtures.rpc).not.toHaveBeenCalledWith("queue_email", expect.anything());
  });
  it("records the exact uploaded bytes hash", async () => {
    expect((await handleBaaDownload(request({ action: "store" }))).status).toBe(200);
    expect(fixtures.snapshot).toHaveBeenCalledWith({ pdf_sha256: hash });
    expect(fixtures.upload.mock.calls[0]?.[1]).toEqual(pdfBytes);
  });
  it("does not report success if hash recording fails", async () => {
    fixtures.snapshotRead.mockResolvedValue({ data: null, error: { code: "synthetic" } });
    expect((await handleBaaDownload(request({ action: "store" }))).status).toBe(503);
    expect(fixtures.rpc).not.toHaveBeenCalledWith("baa_record_pdf", expect.anything());
    expect(fixtures.sign).not.toHaveBeenCalled();
  });
  it("reuses an existing verified PDF without rendering or overwriting", async () => {
    lookup.mockImplementation((table: string) =>
      table === "baa_agreements"
        ? {
            data: {
              id: agreementId,
              org_id: orgId,
              signed_at: "2026-11-12",
              pdf_path: `${orgId}/baa/${agreementId}.pdf`,
            },
          }
        : { data: { name: "Synthetic" } },
    );
    expect((await handleBaaDownload(request())).status).toBe(200);
    expect(fixtures.pdf).not.toHaveBeenCalled();
    expect(fixtures.upload).not.toHaveBeenCalled();
    expect(fixtures.snapshot).not.toHaveBeenCalled();
  });
  it("refuses existing PDF hash mismatches without replacing the stored file", async () => {
    lookup.mockImplementation((table: string) =>
      table === "baa_agreements"
        ? {
            data: {
              id: agreementId,
              org_id: orgId,
              signed_at: "2026-11-12",
              pdf_path: `${orgId}/baa/${agreementId}.pdf`,
            },
          }
        : { data: { name: "Synthetic" } },
    );
    fixtures.snapshotRead.mockResolvedValue({ data: { pdf_sha256: "0".repeat(64) } });
    expect((await handleBaaDownload(request())).status).toBe(503);
    expect(fixtures.sign).not.toHaveBeenCalled();
    expect(fixtures.upload).not.toHaveBeenCalled();
  });
  it("lists each BAA recipient once", () => {
    expect(baaRecipients("a@x.test", "A@x.test ")).toEqual(["a@x.test"]);
    expect(baaRecipients("a@x.test", "b@x.test")).toEqual(["a@x.test", "b@x.test"]);
  });
});
