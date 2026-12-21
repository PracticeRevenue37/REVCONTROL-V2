// Supabase Send Email hook: sign-in emails rendered from the RevControl templates and sent through Microsoft 365.
// Logs only the action type and a fixed code; never the address, link or token.
import * as React from "react";
import { render } from "@react-email/render";
import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { SignupEmail } from "@/lib/email-templates/signup";
import { InviteEmail } from "@/lib/email-templates/invite";
import { MagicLinkEmail } from "@/lib/email-templates/magic-link";
import { RecoveryEmail } from "@/lib/email-templates/recovery";
import { EmailChangeEmail } from "@/lib/email-templates/email-change";
import { ReauthenticationEmail } from "@/lib/email-templates/reauthentication";
import { AUTH_NOTICES, type AuthNoticeProps } from "@/lib/email-templates/auth-notice";
import { isProductionEnv, serverAppEnv } from "@/lib/app-env";
import { graphSendMail } from "./_shared/microsoft-graph.server";

const SITE_NAME = "RevControl";
const SITE_URL = "https://revcontrolai.com";
const REPLY_TO = "info@revcontrolai.com";

const KINDS = {
  signup: ["signup", SignupEmail],
  invite: ["invite", InviteEmail],
  magiclink: ["magic-link", MagicLinkEmail],
  recovery: ["recovery", RecoveryEmail],
  email_change: ["email-change", EmailChangeEmail],
  reauthentication: ["reauthentication", ReauthenticationEmail],
} as const satisfies Record<
  string,
  readonly [keyof typeof AUTH_NOTICES, React.ComponentType<AuthNoticeProps>]
>;

const Payload = z.object({
  user: z.object({ email: z.string().email().max(320), new_email: z.string().max(320).optional() }),
  email_data: z.object({
    email_action_type: z.enum(Object.keys(KINDS) as [keyof typeof KINDS, ...(keyof typeof KINDS)[]]),
    token: z.string().max(64).optional(),
    token_hash: z.string().max(256).optional(),
    token_hash_new: z.string().max(256).optional(),
    redirect_to: z.string().max(2048).optional(),
  }),
});

/** Same link form Supabase puts in its own emails, so landing pages do not change. */
export function authEmailLink(base: string, tokenHash: string, type: string, redirectTo?: string) {
  const url = new URL(`${base.replace(/\/+$/, "")}/auth/v1/verify`);
  if (url.protocol !== "https:") throw new Error("AUTH_EMAIL_LINK_INVALID");
  url.searchParams.set("token", tokenHash);
  url.searchParams.set("type", type);
  if (redirectTo) url.searchParams.set("redirect_to", redirectTo);
  return url.href;
}

const fail = (status: number, code: string) =>
  Response.json({ error: { http_code: status, message: code } }, { status });

export async function handleAuthEmailHook(request: Request): Promise<Response> {
  const secret = process.env["SEND_EMAIL_HOOK_SECRET"]?.trim();
  const raw = await request.text();
  if (raw.length > 16384) return fail(413, "AUTH_EMAIL_TOO_LARGE");
  if (!secret) return fail(401, "AUTH_EMAIL_UNAUTHORIZED");
  let verified: unknown;
  try {
    verified = new Webhook(secret.replace(/^v1,whsec_/, "")).verify(raw, {
      "webhook-id": request.headers.get("webhook-id") ?? "",
      "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
      "webhook-signature": request.headers.get("webhook-signature") ?? "",
    });
  } catch {
    return fail(401, "AUTH_EMAIL_UNAUTHORIZED");
  }
  const parsed = Payload.safeParse(verified);
  if (!parsed.success) return fail(400, "AUTH_EMAIL_PAYLOAD_INVALID");
  const { user, email_data: d } = parsed.data;
  const type = d.email_action_type;
  const [notice, Template] = KINDS[type];
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  const log = (code: string) => console.log(JSON.stringify({ auth_email: type, code }));

  // [recipient, token hash]; Supabase names the pair backwards for email change:
  // the current address gets token_hash_new, the new address gets token_hash.
  const sends: [string, string | undefined][] = [];
  if (type === "reauthentication") sends.push([user.email, undefined]);
  else if (type === "email_change") {
    const next = z.string().email().safeParse(user.new_email);
    if (!next.success || !d.token_hash) return fail(400, "AUTH_EMAIL_PAYLOAD_INVALID");
    if (d.token_hash_new) sends.push([user.email, d.token_hash_new]);
    sends.push([next.data, d.token_hash]);
  } else {
    if (!d.token_hash) return fail(400, "AUTH_EMAIL_PAYLOAD_INVALID");
    sends.push([user.email, d.token_hash]);
  }

  const { stagingAllows } = await import("./email-delivery.server");
  const production = isProductionEnv(serverAppEnv());
  for (const [to, hash] of sends) {
    if (!production && !stagingAllows(to)) {
      log("STAGING_SUPPRESSED");
      continue;
    }
    let html: string;
    try {
      const props: AuthNoticeProps = {
        siteName: SITE_NAME,
        siteUrl: SITE_URL,
        recipient: to,
        email: user.email,
        ...(user.new_email ? { newEmail: user.new_email } : {}),
        ...(hash
          ? { confirmationUrl: authEmailLink(process.env["SUPABASE_URL"] ?? "", hash, type, d.redirect_to) }
          : { token: d.token ?? "" }),
      };
      html = await render(React.createElement(Template, props));
    } catch {
      log("AUTH_EMAIL_RENDER_FAILED");
      return fail(500, "AUTH_EMAIL_RENDER_FAILED");
    }
    // Supabase waits about 5 seconds for this hook.
    const sent = await graphSendMail(
      { to, subject: AUTH_NOTICES[notice][0], html, replyTo: REPLY_TO },
      4500,
    );
    if (!sent.ok) {
      log(sent.code);
      return fail(500, sent.code);
    }
  }
  log("SENT");
  return Response.json({});
}
