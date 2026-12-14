// Email delivery providers (PRD 14.3). Server-only.
// EMAIL_PROVIDER = "managed" (default) | "paubox" | "zeptomail" | "microsoft" (Graph, MS_* secrets) | "gmail" (standby, requires EMAIL_GMAIL_FALLBACK_ENABLED=true)
// From: EMAIL_FROM_NAME + EMAIL_FROM_ADDRESS (or legacy EMAIL_FROM "Name <addr>").
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import regularFont from "./fonts/baa-regular";
import boldFont from "./fonts/baa-bold";
import logoBytes from "./fonts/baa-logo";
import { baaText } from "@/data/baa";
import { reflowBaaSection } from "@/lib/baa-signature";
import { formatBaaDateTime, formatBaaSigningDate } from "@/lib/format";
import { guardDisclosure } from "./_shared/disclosure.server";
import { isProductionEnv, serverAppEnv } from "@/lib/app-env";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import { renderEmail } from "@/lib/email-templates";
import { EmailAPIError } from "@lovable.dev/email-js";
import { graphSendMail, microsoftConfigured } from "./_shared/microsoft-graph.server";

/** Outside production, only addresses on STAGING_EMAIL_ALLOWLIST (comma list of emails or @domains) may receive mail. */
export function stagingAllows(
  to: string,
  allowlist = env("STAGING_EMAIL_ALLOWLIST") ?? "",
): boolean {
  const addr = to.trim().toLowerCase();
  return allowlist
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .some((x) => (x.startsWith("@") ? addr.endsWith(x) : addr === x));
}

export type Attachment = { filename: string; contentBase64: string; contentType: string };
export type Outgoing = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: Attachment[];
  idempotencyKey?: string;
  template?: string;
  templateData?: Record<string, string | undefined>;
};
export type SendResult = { ok: true } | { ok: false; code: string };

const env = (k: string) => process.env[k];

export function emailProvider(): "managed" | "resend" | "postmark" | "gmail" | "paubox" | "zeptomail" | "microsoft" {
  // Standby Gmail requires an explicit server-side enable; never retry uncertain managed sends through it.
  if (env("EMAIL_GMAIL_FALLBACK_ENABLED") === "true" && env("EMAIL_PROVIDER") === "gmail") return "gmail";
  if (env("EMAIL_PROVIDER")?.trim().toLowerCase() === "paubox") return "paubox";
  if (env("EMAIL_PROVIDER")?.trim().toLowerCase() === "zeptomail") return "zeptomail";
  if (env("EMAIL_PROVIDER")?.trim().toLowerCase() === "microsoft") return "microsoft";
  return "managed";
}

/** Zoho ZeptoMail US send endpoint; override with ZEPTOMAIL_API_URL for other data centres. */
export const ZEPTOMAIL_DEFAULT_URL = "https://api.zeptomail.com/v1.1/email";

export function fromAddress(): string {
  return "RevControl <noreply@revcontrolai.com>";
}

export function replyTo(): string {
  return "info@revcontrolai.com";
}

export function providerConfigured(provider = emailProvider()): boolean {
  if (provider === "managed") return !!env("LOVABLE_API_KEY");
  if (provider === "paubox") return !!env("PAUBOX_API_KEY");
  if (provider === "zeptomail") return !!env("ZEPTOMAIL_API_KEY");
  if (provider === "microsoft") return microsoftConfigured();
  if (provider === "gmail") return !!(env("GOOGLE_MAIL_API_KEY") && env("LOVABLE_API_KEY"));
  return provider === "postmark"
    ? !!env("POSTMARK_SERVER_TOKEN")
    : !!(env("RESEND_API_KEY") && env("LOVABLE_API_KEY"));
}

/** UTF-8 MIME preserves the shared HTML/plain-text templates and explicitly requested attachments. */
export function gmailRaw(m: Outgoing, from: string, reply: string): string {
  const header = (value: string) => {
    if (new RegExp(String.raw`[\r\n\x00]`).test(value)) throw new Error("INVALID_EMAIL_HEADER");
    return value;
  };
  const base64 = (value: string) => {
    let binary = "";
    for (const byte of new TextEncoder().encode(value)) binary += String.fromCharCode(byte);
    return btoa(binary);
  };
  const wrap = (value: string) => value.match(/.{1,76}/g)?.join("\r\n") ?? "";
  const mixed = `mixed_${crypto.randomUUID()}`,
    alternative = `alternative_${crypto.randomUUID()}`;
  const subject = header(m.subject);
  const lines = [
    `From: ${header(from)}`,
    `To: ${header(m.to)}`,
    `Reply-To: ${header(reply)}`,
    `Subject: =?UTF-8?B?${base64(subject)}?=`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
    "",
    `--${mixed}`,
    `Content-Type: multipart/alternative; boundary="${alternative}"`,
    "",
  ];
  for (const [type, body] of [
    ["text/plain", m.text ?? ""],
    ["text/html", m.html],
  ]) {
    lines.push(
      `--${alternative}`,
      `Content-Type: ${type}; charset=UTF-8`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap(base64(body)),
    );
  }
  lines.push(`--${alternative}--`);
  for (const attachment of m.attachments ?? []) {
    const filename = header(attachment.filename).replace(/["\\]/g, "_");
    const contentType = header(attachment.contentType);
    if (
      !/^[\w.+-]+\/[\w.+-]+$/.test(contentType) ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(attachment.contentBase64)
    )
      throw new Error("INVALID_EMAIL_ATTACHMENT");
    lines.push(
      `--${mixed}`,
      `Content-Type: ${contentType}`,
      `Content-Disposition: attachment; filename="${filename}"`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap(attachment.contentBase64),
    );
  }
  lines.push(`--${mixed}--`, "");
  return base64(lines.join("\r\n")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Sends one email. Never returns provider body text (it may echo addresses) — only a fixed code. */
export async function deliver(m: Outgoing, testProvider?: "paubox"): Promise<SendResult> {
  // Gmail/Postmark retries can duplicate an uncertain send; booking uses the durable outbox lease.
  if (testProvider && !/^revlensucontrolbilling\+[a-z0-9._-]+@gmail\.com$/i.test(m.to))
    return { ok: false, code: "TEST_RECIPIENT_NOT_ALLOWED" };
  const provider = testProvider ?? emailProvider();
  const from = provider === "gmail" ? "RevControl <revlensucontrolbilling@gmail.com>" : fromAddress();
  if (!isProductionEnv(serverAppEnv()) && !stagingAllows(m.to))
    return { ok: false, code: "STAGING_SUPPRESSED" };
  if (!providerConfigured(provider)) return { ok: false, code: "EMAIL_NOT_CONFIGURED" };
  try {
    if (m.attachments?.length) return { ok: false, code: "EMAIL_ATTACHMENTS_FORBIDDEN" };
    if (!m.template || !m.idempotencyKey) return { ok: false, code: "EMAIL_TEMPLATE_REQUIRED" };
      let source: ReturnType<typeof renderEmail>;
      try {
        source = renderEmail(m.template, m.templateData ?? {}, "https://revcontrolai.com");
      } catch {
        return { ok: false, code: "EMAIL_TEMPLATE_INVALID" };
      }
      if (m.subject !== source.subject || m.html !== source.html || m.text !== source.text)
        return { ok: false, code: "EMAIL_CONTENT_INVALID" };
    if (provider === "managed") {
      const sent = await sendTemplateEmail(m.template, m.to, {
        templateData: m.templateData ?? {}, idempotencyKey: m.idempotencyKey,
      });
      return sent.sent ? { ok: true } : { ok: false, code: "RECIPIENT_SUPPRESSED" };
    }
    await guardDisclosure(`${m.subject}\n${m.html}\n${m.text ?? ""}`, "email");
    if (provider === "microsoft")
      return await graphSendMail({ to: m.to, subject: m.subject, html: m.html, replyTo: replyTo() });
    let res: Response;
    if (provider === "paubox") {
      res = await fetch("https://api.paubox.com/v1/email/messages", {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(25000),
        headers: {
          Authorization: `Bearer ${env("PAUBOX_API_KEY")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ data: { message: {
          recipients: [m.to],
          headers: { subject: m.subject, from: "RevControl <info@revcontrolai.com>", "reply-to": "info@revcontrolai.com" },
          content: { "text/plain": m.text ?? "", "text/html": m.html },
          attachments: (m.attachments ?? []).map((a) => ({
            fileName: a.filename, contentType: a.contentType, content: a.contentBase64,
          })),
        } } }),
      });
    } else if (provider === "zeptomail") {
      res = await fetch(env("ZEPTOMAIL_API_URL") || ZEPTOMAIL_DEFAULT_URL, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(25000),
        headers: {
          Authorization: `Zoho-enczapikey ${env("ZEPTOMAIL_API_KEY")}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          from: { address: "info@revcontrolai.com", name: "RevControl" },
          to: [{ email_address: { address: m.to } }],
          reply_to: [{ address: replyTo() }],
          subject: m.subject,
          htmlbody: m.html,
          textbody: m.text ?? "",
        }),
      });
    } else if (provider === "gmail") {
      res = await fetch(
        "https://connector-gateway.lovable.dev/google_mail/gmail/v1/users/me/messages/send",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env("LOVABLE_API_KEY")}`,
            "X-Connection-Api-Key": env("GOOGLE_MAIL_API_KEY") ?? "",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ raw: gmailRaw(m, from, replyTo()) }),
        },
      );
    } else if (provider === "postmark") {
      res = await fetch("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: {
          "X-Postmark-Server-Token": env("POSTMARK_SERVER_TOKEN") ?? "",
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          From: from,
          To: m.to,
          Subject: m.subject,
          HtmlBody: m.html,
          TextBody: m.text,
          ReplyTo: replyTo(),
          MessageStream: "outbound",
          Attachments: (m.attachments ?? []).map((a) => ({
            Name: a.filename,
            Content: a.contentBase64,
            ContentType: a.contentType,
          })),
        }),
      });
    } else {
      res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env("LOVABLE_API_KEY")}`,
          "X-Connection-Api-Key": env("RESEND_API_KEY") ?? "",
          ...(m.idempotencyKey ? { "Idempotency-Key": m.idempotencyKey } : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [m.to],
          subject: m.subject,
          html: m.html,
          text: m.text,
          reply_to: replyTo(),
          attachments: (m.attachments ?? []).map((a) => ({
            filename: a.filename,
            content: a.contentBase64,
          })),
        }),
      });
    }
    if (!res.ok) {
      await res.text().catch(() => "");
      return { ok: false, code: `PROVIDER_REJECTED_${res.status}` };
    }
    if (provider === "paubox") {
      const receipt = await res.json().catch(() => null) as { data?: string; sourceTrackingId?: string; errors?: unknown } | null;
      if (receipt?.errors || receipt?.data !== "Service OK" || !receipt.sourceTrackingId)
        return { ok: false, code: "PAUBOX_ACCEPTANCE_INVALID" };
    }
    return { ok: true };
  } catch (error) {
    if (error instanceof EmailAPIError) {
      if (error.code === "recipient_suppressed") return { ok: false, code: "RECIPIENT_SUPPRESSED" };
      if (error.status === 429) return { ok: false, code: "EMAIL_RATE_LIMITED" };
    }
    return { ok: false, code: "PROVIDER_UNAVAILABLE" };
  }
}

/** Render new agreements only; retained signed PDF bytes are verified, never regenerated. */
export async function baaPdf(sig: {
  practice: string;
  signer: string;
  title?: string | null;
  version: string;
  signedAt: string;
  ip?: string | null;
  agreementId?: string;
  timezone?: string | null;
  /** 2026-11-10 acceptance snapshot that fills the Covered Entity signature column. */
  details?: {
    entity: string;
    address: string;
    npiTin: string;
    signature: string;
    email: string;
  } | null;
}): Promise<string> {
  const text = baaText(sig.version);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const decodeFont = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const font = await pdf.embedFont(decodeFont(regularFont), {
      subset: true,
      features: { liga: false },
    }),
    bold = await pdf.embedFont(decodeFont(boldFont), { subset: true, features: { liga: false } });
  const W = 612,
    H = 792,
    M = 54,
    size = 10.5,
    lh = 15;
  const ink = rgb(0.067, 0.067, 0.067),
    cream = rgb(0.969, 0.949, 0.91),
    muted = rgb(0.357, 0.4, 0.463);
  const footerTop = 76;
  let page = pdf.addPage([W, H]),
    y = H - 142;
  page.drawRectangle({ x: 0, y: H - 106, width: W, height: 106, color: ink });
  const logo = await pdf.embedPng(decodeFont(logoBytes));
  page.drawImage(logo, { x: M, y: H - 51, width: 170, height: (170 * logo.height) / logo.width });
  page.drawText("by UControl Billing · Revenue Cycle Management", {
    x: M,
    y: H - 75,
    size: 10,
    font,
    color: cream,
  });
  const newPage = () => {
    page = pdf.addPage([W, H]);
    y = H - M;
  };
  const line = (t: string, f = font, s = size) => {
    // Fail closed instead of silently substituting an unsupported signer character.
    if ([...t].some((c) => !f.getCharacterSet().includes(c.codePointAt(0) ?? 0)))
      throw new Error("BAA_PDF_UNSUPPORTED_CHARACTER");
    if (y < footerTop) newPage();
    page.drawText(t, { x: M, y, size: s, font: f, color: ink });
    y -= s === size ? lh : s + 6;
  };
  const para = (t: string, f = font, s = size) => {
    let cur = "";
    for (const w of t.split(/\s+/)) {
      const next = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(next, s) > W - 2 * M) {
        line(cur, f, s);
        cur = w;
      } else cur = next;
    }
    if (cur) line(cur, f, s);
    y -= 6;
  };
  para(text.title, bold, 14);
  para(formatBaaSigningDate(sig.signedAt, sig.timezone));
  para(`Version ${sig.version}`, font, 8);
  para(`Practice: ${sig.practice}`);
  for (const [h, body] of text.sections) {
    if (y < footerTop + 5 * lh) newPage();
    para(h, bold);
    for (const p of reflowBaaSection(body)) para(p);
  }
  if (text.signatureRows) {
    const fill: Record<string, string> = {
      "{{client_entity_name}}": sig.details?.entity ?? "",
      "{{client_address}}": sig.details?.address ?? "",
      "{{client_signature}}": sig.details?.signature ?? "",
      "{{signer_name}}": sig.signer,
      "{{signer_title}}": sig.title ?? "",
      "{{signer_email}}": sig.details?.email ?? "",
      "{{acceptance_datetime}}": formatBaaDateTime(sig.signedAt, sig.timezone),
      "{{client_npi_tin}}": sig.details?.npiTin ?? "",
      "{{acceptance_ip}}": sig.ip ?? "",
    };
    y -= 6;
    if (y < footerTop + 5 * lh) newPage();
    const widths = [96, 204, 204];
    const cellLines = (value: string, width: number) => {
      const lines: string[] = [];
      let current = "";
      for (const char of value) {
        if (!font.getCharacterSet().includes(char.codePointAt(0) ?? 0))
          throw new Error("BAA_PDF_UNSUPPORTED_CHARACTER");
        if (font.widthOfTextAtSize(current + char, size) > width - 16) {
          const split = current.lastIndexOf(" ");
          if (split > 0) {
            lines.push(current.slice(0, split));
            current = current.slice(split + 1);
          } else {
            lines.push(current);
            current = "";
          }
        }
        current += char;
      }
      if (current) lines.push(current);
      return lines;
    };
    const drawRow = (values: string[], header = false) => {
      const cells = values.map((value, i) => cellLines(value, widths[i] ?? 96));
      const height = Math.max(...cells.map((cell) => cell.length)) * lh + 16;
      let x = M;
      for (const [i, cell] of cells.entries()) {
        const width = widths[i] ?? 96;
        page.drawRectangle({
          x,
          y: y - height,
          width,
          height,
          borderWidth: 0.5,
          borderColor: muted,
          ...(header ? { color: cream } : {}),
        });
        for (const [n, value] of cell.entries())
          page.drawText(value, {
            x: x + 8,
            y: y - 8 - size - n * lh,
            size,
            font: header ? bold : font,
            color: ink,
          });
        x += width;
      }
      y -= height;
    };
    const headers = ["Field", "Business Associate", "Covered Entity"];
    drawRow(headers, true);
    for (const [label, ba, ce] of text.signatureRows) {
      const values = [label, ba, fill[ce] ?? ce];
      const height =
        Math.max(...values.map((value, i) => cellLines(value, widths[i] ?? 96).length)) * lh + 16;
      if (y - height < footerTop) {
        newPage();
        drawRow(headers, true);
      }
      drawRow(values);
    }
  }
  // Keep the signed evidence record distinct from the canonical signature table.
  newPage();
  para("Signature record", bold);
  para(`Signed by: ${sig.signer}${sig.title ? `, ${sig.title}` : ""}`);
  para(`BAA version: ${sig.version}`);
  const at = new Date(sig.signedAt);
  para(
    `Signed at (UTC): ${isNaN(+at) ? sig.signedAt : at.toISOString().replace("T", " ").slice(0, 19)}`,
  );
  if (!isNaN(+at))
    para(
      `Signed at (America/New_York): ${at.toLocaleString("en-US", { timeZone: "America/New_York" })}`,
    );
  if (sig.ip) para(`IP address: ${sig.ip}`);
  y -= 6;
  para("Signed electronically", bold);
  para(
    `This agreement was signed electronically through the REVCONTROL portal by UControl Billing.${sig.agreementId ? ` Agreement ID: ${sig.agreementId}` : ""}`,
  );
  para("This document contains no patient information.");
  const pages = pdf.getPages();
  for (const [i, p] of pages.entries()) {
    p.drawLine({ start: { x: M, y: 61 }, end: { x: W - M, y: 61 }, thickness: 0.5, color: cream });
    p.drawText("REVCONTROL by UControl Billing · Revenue Cycle Management", {
      x: M,
      y: 49,
      size: 7,
      font,
      color: muted,
    });
    p.drawText("info@revcontrolai.com · ucontrolbilling.com", {
      x: M,
      y: 37,
      size: 7,
      font,
      color: muted,
    });
    p.drawText(`BAA ${sig.version} · Agreement ID: ${sig.agreementId ?? "Not recorded"}`, {
      x: M,
      y: 25,
      size: 7,
      font,
      color: muted,
    });
    const counter = `Page ${i + 1} of ${pages.length}`;
    p.drawText(counter, {
      x: W - M - font.widthOfTextAtSize(counter, 7),
      y: 49,
      size: 7,
      font,
      color: muted,
    });
  }
  const bytes = await pdf.save();
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
