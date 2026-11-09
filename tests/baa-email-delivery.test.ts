import { describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({
  deliver: vi.fn().mockResolvedValue({ ok: true }),
  baaPdf: vi.fn().mockResolvedValue("UERG"),
}));
vi.mock("../src/backend/fns/email-delivery.server", () => ({
  deliver: provider.deliver,
  providerConfigured: () => true,
  emailProvider: () => "resend",
  baaPdf: provider.baaPdf,
}));
import { processOutbox } from "../src/backend/fns/send-email.server";

describe("BAA signed email", () => {
  it("attaches the signed BAA PDF copy, and keeps signer details out of the email body", async () => {
    const chain = {
      in: () => chain,
      lt: () => chain,
      or: () => chain,
      order: () => chain,
      limit: async () => ({
        data: [
          {
            id: 1,
            to_email: "synthetic@example.test",
            template: "baa_signed",
            org_id: "org-1",
            attempts: 0,
            data: { signer: "Patient, Test 0115" },
          },
        ],
      }),
    };
    const one = (row: object) => {
      const q: any = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: () => q,
        maybeSingle: async () => ({ data: row }),
      };
      return q;
    };
    const from = vi.fn((table: string) => {
      if (table === "email_outbox")
        return { select: () => chain, update: () => ({ eq: async () => ({ error: null }) }) };
      if (table === "baa_agreements")
        return one({
          id: "agr-1",
          baa_version: "1",
          signer_name: "Synthetic Signer",
          signer_title: "Owner",
          signed_ip: "192.0.2.1",
          signed_at: "2026-01-01T00:00:00Z",
        });
      if (table === "organizations")
        return one({ name: "Synthetic Practice", timezone: "America/New_York" });
      throw new Error("unexpected table " + table);
    });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const result = await processOutbox({
        from,
        rpc: async () => ({ data: null, error: null }),
      } as never);
      expect(result.sent).toBe(1);
      const out = provider.deliver.mock.calls[0]?.[0];
      expect(out.subject).toBe("Your Business Associate Agreement with UControl Billing");
      expect(out.attachments).toEqual([
        { filename: "Signed-BAA.pdf", contentBase64: "UERG", contentType: "application/pdf" },
      ]);
      expect(provider.baaPdf.mock.calls[0]?.[0]).toMatchObject({
        agreementId: "agr-1",
        practice: "Synthetic Practice",
        timezone: "America/New_York",
      });
      expect(out.html).not.toContain("Synthetic Signer");
      expect(out.html).not.toContain("Patient, Test 0115");
    } finally {
      log.mockRestore();
    }
  });
});
