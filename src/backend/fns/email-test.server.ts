import { authenticatedSecurity, takeRate } from "./_shared/security.server";
import { deliver, providerConfigured } from "./email-delivery.server";
import { EMAIL_TEMPLATES, SAMPLE_DATA, renderEmail } from "@/lib/email-templates";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const DOMAIN_UNVERIFIED = "Sending domain not verified yet";

/** Fixed provider codes that mean the sender domain is not ready yet. */
export const isDomainProblem = (code: string) =>
  code === "EMAIL_NOT_CONFIGURED" || /^PROVIDER_REJECTED_(403|422)$/.test(code);

/** Admin-only: send one preview email (fictional sample data) to the admin's own address. */
export async function handleEmailTest(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  const { data: isAdmin } = await auth.db.rpc("is_admin");
  if (!isAdmin || !auth.user.email) return reply({ error: "Not allowed." }, 403);
  if (!(await takeRate(`email-test:${auth.user.id}`, 5, 3600)))
    return reply({ error: "Too many test emails. Try again later." }, 429);
  const body = await request.json().catch(() => null);
  const testProvider = body?.provider === "paubox" ? "paubox" as const : undefined;
  const recipient = testProvider ? body?.to : auth.user.email;
  if (testProvider && (typeof recipient !== "string" || !/^revlensucontrolbilling\+[a-z0-9._-]+@gmail\.com$/i.test(recipient)))
    return reply({ error: "Use an approved Gmail plus-address for the Paubox test." }, 400);
  const template = (EMAIL_TEMPLATES as readonly string[]).includes(body?.template)
    ? (body.template as string)
    : "welcome";
  if (!providerConfigured(testProvider))
    return reply({ error: DOMAIN_UNVERIFIED, code: "DOMAIN_UNVERIFIED" }, 409);
  const base = "https://revcontrolai.com";
  const mail = renderEmail(template, SAMPLE_DATA, base);
  const r = await deliver({
    to: recipient,
    subject: mail.subject,
    template,
    templateData: {},
    idempotencyKey: `admin-email-test:${auth.user.id}:${template}:${crypto.randomUUID()}`,
    html: mail.html,
    text: mail.text,
  }, testProvider);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    action: r.ok ? "email_test_sent" : `email_test_failed`,
    entity: "email",
  });
  if (!r.ok)
    return reply(
      isDomainProblem(r.code)
        ? { error: DOMAIN_UNVERIFIED, code: "DOMAIN_UNVERIFIED" }
        : { error: "The test email could not be sent. Please try again later.", code: r.code },
      isDomainProblem(r.code) ? 409 : 502,
    );
  return reply({ ok: true, to: recipient, ...(testProvider ? { provider: testProvider, deliveryConfirmed: false } : {}) });
}

export const getHandler = () => handleEmailTest;
