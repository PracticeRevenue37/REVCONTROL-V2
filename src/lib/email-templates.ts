// Shared branded email layout + every app email (PRD 14.3). Pure and browser-safe so the
// admin preview renders the exact same HTML the server sends. Emails never contain PHI or
// dollar amounts — they link to the secure portal instead.
export type EmailData = Record<string, string | undefined>;
export type RenderedEmail = { subject: string; html: string; text: string };
import { validatedBrand, type PartnerBrand } from "./enterprise";

import revcontrolLogo from "../../public/brand/revcontrol-logo.png.asset.json";

const COLORS = {
  ink: "#111111",
  cream: "#F7F2E8",
  orange: "#F26A21",
  body: "#2B2F36",
  muted: "#5B6676",
  line: "#E6DFD2",
};
export const SUPPORT = "info@revcontrolai.com";
const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  );

type Block =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "button"; label: string; href: string }
  | { kind: "note"; text: string };

export function layout(
  title: string,
  blocks: Block[],
  partner?: PartnerBrand | null,
  teamOnly = false,
): { html: string; text: string } {
  const accountNotice = "You received this email because you have an account on the REVCONTROL audit platform.";
  const brand = validatedBrand(partner),
    C = {
      ...COLORS,
      ink: brand?.primary_color ?? COLORS.ink,
      orange: brand?.accent_color ?? COLORS.orange,
    };
  const body = blocks
    .map((b) => {
      if (b.kind === "p")
        return `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.body}">${esc(b.text)}</p>`;
      if (b.kind === "note")
        return `<p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:${C.muted}">${esc(b.text)}</p>`;
      if (b.kind === "list")
        return `<ol style="margin:0 0 16px;padding-left:20px;font-size:16px;line-height:1.7;color:${C.body}">${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ol>`;
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px"><tr><td style="border-radius:999px;background:${C.ink}">
      <a href="${esc(b.href)}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px;border-bottom:3px solid ${C.orange}">${esc(b.label)}</a></td></tr></table>`;
    })
    .join("\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.cream};font-family:Outfit,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${C.line};border-radius:16px;overflow:hidden">
<tr><td style="background:${C.ink};padding:20px 28px">
  <img src="${esc(brand?.logo_data ?? `https://rcm-audit.lovable.app${revcontrolLogo.url}`)}" alt="${esc(brand?.name ?? "RevControl")}" width="256" height="32" style="display:block;max-width:100%;height:auto;object-fit:contain">
  <span style="display:block;font-size:12px;color:#d9d4ca">by UControl Billing · Revenue Cycle Management</span></td></tr>
<tr><td style="padding:28px">
  <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:${C.ink}">${esc(title)}</h1>
  ${body}</td></tr>
<tr><td style="background:${C.cream};padding:18px 28px;font-size:12px;line-height:1.6;color:${C.muted}">
  REVCONTROL by UControl Billing · Revenue Cycle Management · <a href="mailto:${SUPPORT}" style="color:${C.muted}">${SUPPORT}</a> · <a href="https://ucontrolbilling.com" style="color:${C.muted}">ucontrolbilling.com</a><br>
  ${teamOnly ? "" : `${accountNotice} `}For your privacy, this email never contains patient information.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    brand?.name ?? "REVCONTROL",
    title,
    "",
    ...blocks.map((b) =>
      b.kind === "list"
        ? b.items.map((i, n) => `${n + 1}. ${i}`).join("\n")
        : b.kind === "button"
          ? `${b.label}: ${b.href}`
          : b.text,
    ),
    "",
    "—",
    `REVCONTROL by UControl Billing · ${SUPPORT} · ucontrolbilling.com`,
    ...(teamOnly ? [] : [accountNotice]),
  ]
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n");
  return { html, text };
}

export const REPORT_TIMING = "Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day.";

// Only fixed text and a narrowly validated invitation capability reach outbound mail.
export const EMAIL_NOTICES = {
  call_request_team: ["New booking request", "A booking request was received. Sign in to review it.", "/admin/support"],
  welcome: ["Your RevControl account is ready", "Your account is ready. Sign in to continue your setup.", "/app"],
  baa_signed: ["Your agreement was signed", "Your agreement was signed. Sign in to view and download the signed copy.", "/app/baa"],
  upload_problem: ["An upload needs attention", "An upload needs attention. Sign in to review the next steps.", "/app/upload"],
  report_ready: ["Your audit report is ready", "Your audit report is ready. Sign in to view it.", "/app/audits"],
  tier2_report_ready: ["Your documentation audit is ready", "Your documentation audit is ready. Sign in to view it.", "/app/audits"],
  sample_ready: ["Your chart-note list is ready", "Your chart-note list is ready. Sign in to review the requested notes.", "/app/audits"],
  reminder_upload: ["Your audit is waiting for uploads", "Your audit is waiting for uploads. Sign in to continue.", "/app/upload"],
  repeat_audit_declined: ["Your audit request was reviewed", "Your audit request was reviewed. Sign in to view the decision.", "/app"],
  reaudit_due: ["Your re-audit reminder", "A re-audit reminder is available. Sign in to review it.", "/app/audits"],
  invite: ["You are invited to RevControl", "You have been invited to RevControl. Open the secure invitation to continue.", "/accept-invite"],
  security_lockout: ["Review your account security", "Sign-in was temporarily paused after unsuccessful attempts. Review your account security.", "/reset"],
  mfa_enabled: ["Two-step sign-in was enabled", "Two-step sign-in was enabled. If this was not you, contact support.", "/login"],
  mfa_disabled: ["Two-step sign-in was disabled", "Two-step sign-in was disabled. If this was not you, contact support.", "/login"],
  mfa_reset: ["Two-step sign-in was reset", "Two-step sign-in was reset. Sign in to set it up again.", "/login"],
  mfa_recovery_used: ["A recovery code was used", "A recovery code was used to sign in. If this was not you, contact support.", "/login"],
  password_changed: ["Your password was changed", "Your password was changed. If this was not you, contact support.", "/login"],
  admin_alert: ["An admin item needs attention", "An admin item needs attention. Sign in to review it.", "/admin"],
  admin_new_signup: ["A new practice signed up", "A new practice signed up. Sign in to review the signup.", "/admin/orgs"],
  appeal_deadline: ["An appeal deadline needs attention", "An appeal deadline needs attention. Sign in to review it.", "/app/appeals"],
  monitoring_summary: ["Your monitoring update is ready", "Your monitoring update is ready. Sign in to view it.", "/app/trends"],
  admin_monitoring_review: ["A monthly audit needs review", "A monthly audit needs staff review. Sign in to review it.", "/admin/exclusions"],
} as const;
export type EmailTemplate = keyof typeof EMAIL_NOTICES;
export function emailNotice(template: string, data: EmailData = {}, base = "https://revcontrolai.com") {
  const notice = EMAIL_NOTICES[template as EmailTemplate];
  if (!notice) throw new Error("EMAIL_TEMPLATE_UNKNOWN");
  const origin = new URL(base);
  if (origin.protocol !== "https:" || origin.username || origin.password) throw new Error("EMAIL_ORIGIN_INVALID");
  const path = template === "invite" && /^\/accept-invite\?token=[0-9a-f]{64}$/i.test(data.path ?? "")
    ? data.path : notice[2];
  return { subject: notice[0], message: notice[1], href: `${origin.origin}${path}`, team: template === "call_request_team" || template.startsWith("admin_") };
}
export function renderEmail(template: string, data: EmailData, base: string, _partner?: PartnerBrand | null): RenderedEmail {
  const notice = emailNotice(template, data, base);
  return { subject: notice.subject, ...layout(notice.subject, [
    { kind: "p", text: notice.message },
    { kind: "button", label: template === "invite" ? "Open invitation" : "Sign in to view", href: notice.href },
  ], null, notice.team) };
}

export const EMAIL_TEMPLATES = [
  "call_request_team",
  "welcome",
  "baa_signed",
  "upload_problem",
  "report_ready",
  "tier2_report_ready",
  "sample_ready",
  "reminder_upload",
  "repeat_audit_declined",
  "reaudit_due",
  "invite",
  "security_lockout",
  "mfa_enabled",
  "mfa_disabled",
  "mfa_reset",
  "mfa_recovery_used",
  "password_changed",
  "admin_alert",
  "admin_new_signup",
  "appeal_deadline",
  "monitoring_summary",
  "admin_monitoring_review",
] as const;
export const SAMPLE_DATA: EmailData = {
  practice: "Harborlight Hearing Center",
  role: "staff",
  inviter: "Dana Lee",
  status: "needs_mapping",
  file_label: "charge detail",
  title: "Reference data overdue",
  message: "Reference tables have not been refreshed in 30 days.",
};
