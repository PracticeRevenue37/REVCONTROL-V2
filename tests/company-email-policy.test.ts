import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render } from "@react-email/render";
import { createElement } from "react";
import { EMAIL_TEMPLATES, renderEmail } from "@/lib/email-templates";
import { AuthNotice } from "@/lib/email-templates/auth-notice";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import { deliver, emailProvider, fromAddress, replyTo } from "@/backend/fns/email-delivery.server";

const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@lovable.dev/email-js", async original => ({
  ...await original<typeof import("@lovable.dev/email-js")>(), sendLovableEmail: mocks.send,
}));
const forbidden = ["Patient-Test-Private", "CLM-PRIVATE-104", "ACCT-PRIVATE-205", "MEM-PRIVATE-306", "2026-01-29", "L70.0", "99213", "private-chart.pdf", "Private report narrative"];
const poison = Object.fromEntries(["practice", "name", "first_name", "inviter", "patient_name", "claim", "account", "member", "dos", "diagnosis", "procedure", "file_label", "report", "message", "title", "path", "token", "recipient", "oldEmail", "newEmail", "siteName"].map(key => [key, forbidden.join(" ")]));
beforeEach(() => {
  vi.stubEnv("APP_ENV", "production");
  vi.stubEnv("LOVABLE_API_KEY", "synthetic");
  vi.stubEnv("EMAIL_PROVIDER", "gmail");
  vi.stubEnv("EMAIL_GMAIL_FALLBACK_ENABLED", "");
  mocks.send.mockReset().mockResolvedValue({});
});
afterEach(() => vi.unstubAllEnvs());

it.each(EMAIL_TEMPLATES)("%s ignores all free-form fields in rendered and sent content", async template => {
  const notice = renderEmail(template, poison, "https://revcontrolai.com");
  await sendTemplateEmail(template, "revlensucontrolbilling+emailtest@gmail.com", { templateData: poison, idempotencyKey: `synthetic:${template}` });
  const payload = mocks.send.mock.calls[0]?.[0];
  expect(payload).toBeDefined();
  for (const value of forbidden) {
    for (const body of [notice.subject, notice.html, notice.text, payload?.html, payload?.text, payload?.subject]) expect(body).not.toContain(value);
  }
  expect(payload).toMatchObject({ from: { name: "RevControl", address: "noreply@revcontrolai.com" }, sender_domain: "notify.revcontrolai.com", reply_to: "info@revcontrolai.com" });
  expect(payload?.attachments).toBeUndefined();
});

it.each(["signup", "invite", "magic-link", "recovery", "email-change", "reauthentication"] as const)("auth %s omits personal metadata", async kind => {
  const html = await render(createElement(AuthNotice, { ...poison, kind, confirmationUrl: "https://revcontrolai.com/login" }));
  for (const value of forbidden) expect(html).not.toContain(value);
});
it("uses company delivery by default even with the previous Gmail setting", () => {
  expect(emailProvider()).toBe("managed");
  expect(fromAddress()).toBe("RevControl <noreply@revcontrolai.com>");
  expect(replyTo()).toBe("info@revcontrolai.com");
});
it("rejects attachments before calling the sender", async () => {
  expect(await deliver({ to: "revlensucontrolbilling+emailtest@gmail.com", ...renderEmail("baa_signed", {}, "https://revcontrolai.com"), template: "baa_signed", idempotencyKey: "synthetic:baa", attachments: [{ filename: "private.pdf", contentBase64: "UERG", contentType: "application/pdf" }] })).toEqual({ ok: false, code: "EMAIL_ATTACHMENTS_FORBIDDEN" });
  expect(mocks.send).not.toHaveBeenCalled();
});
it("rejects extra text injected into an otherwise valid notice", async () => {
  const notice = renderEmail("admin_alert", {}, "https://revcontrolai.com");
  expect(await deliver({ ...notice, text: notice.text + forbidden[0], to: "info@revcontrolai.com", template: "admin_alert", idempotencyKey: "synthetic:alert" })).toEqual({ ok: false, code: "EMAIL_CONTENT_INVALID" });
  expect(mocks.send).not.toHaveBeenCalled();
});
it("does not resend suppressed or uncertain delivery through Gmail", async () => {
  mocks.send.mockRejectedValue(new Error("synthetic unavailable"));
  const notice = renderEmail("report_ready", {}, "https://revcontrolai.com");
  expect(await deliver({ ...notice, to: "revlensucontrolbilling+emailtest@gmail.com", template: "report_ready", idempotencyKey: "synthetic:report" })).toEqual({ ok: false, code: "PROVIDER_UNAVAILABLE" });
  expect(mocks.send).toHaveBeenCalledOnce();
});