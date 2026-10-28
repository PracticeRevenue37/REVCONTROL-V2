// Email delivery providers (PRD 14.3). Server-only.
// EMAIL_PROVIDER = "resend" (default) | "postmark"
// From: EMAIL_FROM_NAME + EMAIL_FROM_ADDRESS (or legacy EMAIL_FROM "Name <addr>").
import { PDFDocument, StandardFonts } from "pdf-lib";
import { BAA_SECTIONS, BAA_TITLE } from "@/data/baa";
import { guardDisclosure } from './_shared/disclosure.server';
import { isProductionEnv, serverAppEnv } from '@/lib/app-env';

/** Outside production, only addresses on STAGING_EMAIL_ALLOWLIST (comma list of emails or @domains) may receive mail. */
export function stagingAllows(to: string, allowlist = env('STAGING_EMAIL_ALLOWLIST') ?? ''): boolean {
  const addr = to.trim().toLowerCase();
  return allowlist.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
    .some((x) => (x.startsWith('@') ? addr.endsWith(x) : addr === x));
}

export type Attachment = { filename: string; contentBase64: string; contentType: string };
export type Outgoing = { to: string; subject: string; html: string; text?: string; attachments?: Attachment[] };
export type SendResult = { ok: true } | { ok: false; code: string };

const env = (k: string) => process.env[k];

export function emailProvider(): "resend" | "postmark" {
  return (env("EMAIL_PROVIDER") ?? "resend").toLowerCase() === "postmark" ? "postmark" : "resend";
}

export function fromAddress(): string {
  const name = env("EMAIL_FROM_NAME"), addr = env("EMAIL_FROM_ADDRESS");
  if (addr) return name ? `${name.replace(/[<>"]/g, "")} <${addr}>` : addr;
  return env("EMAIL_FROM") ?? "REVLENS by UControl Billing <no-reply@ucontrolbilling.com>";
}

export function replyTo(): string {
  return env("EMAIL_REPLY_TO") ?? "support@ucontrolbilling.com";
}

export function providerConfigured(): boolean {
  return emailProvider() === "postmark"
    ? !!env("POSTMARK_SERVER_TOKEN")
    : !!(env("RESEND_API_KEY") && env("LOVABLE_API_KEY"));
}

/** Sends one email. Never returns provider body text (it may echo addresses) — only a fixed code. */
export async function deliver(m: Outgoing): Promise<SendResult> {
  const from = fromAddress();
  if (!isProductionEnv(serverAppEnv()) && !stagingAllows(m.to)) return { ok: false, code: 'STAGING_SUPPRESSED' };
  try {
    await guardDisclosure(`${m.subject}\n${m.html}`, 'email');
    let res: Response;
    if (emailProvider() === "postmark") {
      res = await fetch("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: { "X-Postmark-Server-Token": env("POSTMARK_SERVER_TOKEN")!, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ From: from, To: m.to, Subject: m.subject, HtmlBody: m.html, TextBody: m.text, ReplyTo: replyTo(), MessageStream: "outbound",
          Attachments: (m.attachments ?? []).map((a) => ({ Name: a.filename, Content: a.contentBase64, ContentType: a.contentType })) }),
      });
    } else {
      res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env("LOVABLE_API_KEY")}`, "X-Connection-Api-Key": env("RESEND_API_KEY")!, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text, reply_to: replyTo(),
          attachments: (m.attachments ?? []).map((a) => ({ filename: a.filename, content: a.contentBase64 })) }),
      });
    }
    if (!res.ok) { await res.text().catch(() => ""); return { ok: false, code: `PROVIDER_REJECTED_${res.status}` }; }
    return { ok: true };
  } catch {
    return { ok: false, code: "PROVIDER_UNAVAILABLE" };
  }
}

const ascii = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/[^\x20-\x7E]/g, " ");

/** Sensitive signed agreement copy for authenticated portal downloads only; never email it. */
export async function baaPdf(sig: { practice: string; signer: string; title?: string | null; version: string; signedAt: string; ip?: string | null; agreementId?: string; timezone?: string | null }): Promise<string> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 54, size = 10, lh = 14;
  let page = pdf.addPage([W, H]), y = H - M;
  const line = (t: string, f = font, s = size) => {
    if (y < M) { page = pdf.addPage([W, H]); y = H - M; }
    page.drawText(t, { x: M, y, size: s, font: f }); y -= s === size ? lh : s + 6;
  };
  const para = (t: string, f = font) => {
    let cur = "";
    for (const w of ascii(t).split(/\s+/)) {
      const next = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) > W - 2 * M) { line(cur, f); cur = w; } else cur = next;
    }
    if (cur) line(cur, f);
    y -= 6;
  };
  line(ascii(BAA_TITLE), bold, 14);
  para(`Practice: ${sig.practice}`);
  for (const [h, body] of BAA_SECTIONS) { para(h, bold); para(body); }
  y -= 10;
  para("Signature record", bold);
  para(`Signed by: ${sig.signer}${sig.title ? `, ${sig.title}` : ""}`);
  para(`BAA version: ${sig.version}`);
  const at = new Date(sig.signedAt);
  para(`Signed at (UTC): ${isNaN(+at) ? sig.signedAt : at.toISOString().replace("T", " ").slice(0, 19)}`);
  if (sig.timezone && !isNaN(+at)) { try { para(`Signed at (${sig.timezone}): ${at.toLocaleString("en-US", { timeZone: sig.timezone })}`); } catch { /* unknown zone */ } }
  if (sig.ip) para(`IP address: ${sig.ip}`);
  y -= 6; para("Signed electronically", bold);
  para(`This agreement was signed electronically through the REVLENS portal by UControl Billing.${sig.agreementId ? ` Agreement ID: ${sig.agreementId}` : ""}`);
  para("This document contains no patient information.");
  const bytes = await pdf.save();
  let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
