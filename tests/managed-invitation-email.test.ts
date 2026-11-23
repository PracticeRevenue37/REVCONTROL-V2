import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@lovable.dev/email-js", async (original) => ({
  ...await original<typeof import("@lovable.dev/email-js")>(),
  sendLovableEmail: mocks.send,
}));
import { sendTemplateEmail } from "@/lib/email-templates/send-email";

beforeEach(() => {
  vi.stubEnv("LOVABLE_API_KEY", "synthetic-test-key");
  mocks.send.mockReset().mockResolvedValue({ success: true });
});

it("sends only to the approved test address through the configured managed domain", async () => {
  await sendTemplateEmail("invitation-test", "different@example.invalid", { idempotencyKey: "synthetic-invite-test" });
  expect(mocks.send).toHaveBeenCalledOnce();
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
    to: "revlensucontrolbilling+notifytest@gmail.com",
    sender_domain: "notify.revcontrolai.com",
    idempotency_key: "synthetic-invite-test",
  }), expect.anything());
});

it("does not render supplied patient, claim, account or report data", async () => {
  const forbidden = ["SyntheticPatient-NotForEmail", "CLAIM-SYNTHETIC-123", "ACCOUNT-SYNTHETIC-456", "Synthetic private report contents"];
  await sendTemplateEmail("invitation-test", "", { templateData: {
    patient_name: forbidden[0], claim_number: forbidden[1], account_number: forbidden[2], report_contents: forbidden[3],
  } });
  const payload = mocks.send.mock.calls[0]?.[0] as { html: string; text: string; attachments?: unknown } | undefined;
  expect(payload).toBeDefined();
  for (const value of forbidden) {
    expect(payload?.html.includes(value)).toBe(false);
    expect(payload?.text.includes(value)).toBe(false);
  }
  expect(payload?.attachments).toBeUndefined();
});

it.each(["baa_signed", "report_ready", "tier2_report_ready", "sample_ready", "monitoring_summary", "admin_alert", "unknown"])(
  "does not send unregistered operational template %s through managed email", async (template) => {
    await expect(sendTemplateEmail(template, "revlensucontrolbilling+notifytest@gmail.com")).rejects.toThrow("not found");
    expect(mocks.send).not.toHaveBeenCalled();
  },
);