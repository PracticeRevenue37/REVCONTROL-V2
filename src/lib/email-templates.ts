// Shared branded email layout + every app email (PRD 14.3). Pure and browser-safe so the
// admin preview renders the exact same HTML the server sends. Emails never contain PHI or
// dollar amounts — they link to the secure portal instead.
export type EmailData = Record<string, string | undefined>;
export type RenderedEmail = { subject: string; html: string; text: string };
import { validatedBrand, type PartnerBrand } from "./enterprise";
import { looksLikePatientDetails } from "./phi-hint";
import { SLOT_TEXT } from "./booking/hours";

import revcontrolLogo from "../../public/brand/revcontrol-logo.png.asset.json";
export const EMAIL_LOGO_URL = new URL(revcontrolLogo.url, "https://revcontrolai.com").href;

export const EMAIL_COLORS = {
  ink: "#111111",
  cream: "#F2F1EE",
  orange: "#F26A21",
  body: "#2B2F36",
  muted: "#5B6676",
  line: "#E6DFD2",
  white: "#ffffff",
  barEnd: "#E94E38",
  asterisk: "#B84312",
};
const COLORS = EMAIL_COLORS;
export const SUPPORT = "info@revcontrolai.com";
export const EMAIL_ONBOARDING_STEPS = [
  "Confirm your email and sign in.",
  "Turn on two-step sign-in to keep your practice data protected.",
  "Upload your billing files and we'll prepare your free audit report.",
];
export const INVITATION_MESSAGE = "You've been invited to join your practice's workspace on RevControl, the revenue cycle audit platform by UControl Billing. Accept the invitation to set up your account and get secure access to your practice's audit reports and findings.";
// Issued practice invitations last seven days; hosted auth invitations use Email OTP expiry.
export const PRACTICE_INVITATION_EXPIRY_SECONDS = 7 * 86400;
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
  _teamOnly = false,
  copy: { preview?: string; signoff?: string; lastLine?: string } = {},
): { html: string; text: string } {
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
      <a href="${esc(b.href)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${esc(b.label)}</a></td></tr></table><p style="font-size:13px;line-height:1.6;color:${C.muted}">Or copy this link into your browser:<br><a href="${esc(b.href)}" style="color:${C.muted};word-break:break-all">${esc(b.href)}</a></p>`;
    })
    .join("\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="height:3px;background:${C.orange};background-image:linear-gradient(90deg,${C.barEnd},${C.orange});font-size:1px;line-height:3px">&nbsp;</td></tr>
<tr><td style="padding:28px">
  <img src="${esc(brand?.logo_data ?? EMAIL_LOGO_URL)}" alt="RevControl" width="160" height="20" style="display:block;max-width:100%;height:auto;margin-bottom:20px">
  <h1 style="margin:0 0 16px;font-size:24px;line-height:32px;color:${C.ink}">${esc(title)}</h1>
  <p style="font-size:16px;line-height:1.6">Hello,</p>${body}<p style="font-size:16px;line-height:1.6;margin-top:24px">${copy.signoff ? `${esc(copy.signoff)}<br>` : ""}The RevControl team</p>${copy.lastLine ? `<p style="font-size:13px;line-height:1.6;color:${C.muted}">${esc(copy.lastLine)}</p>` : ""}</td></tr>
</table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="background:${C.cream};padding:18px 12px;font-size:12px;line-height:1.6;color:${C.muted};text-align:center">
  RevControl by UControl Billing · <a href="mailto:${SUPPORT}" style="color:${C.muted}">${SUPPORT}</a> · <a href="https://revcontrolai.com" style="color:${C.muted}">revcontrolai.com</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    brand?.name ?? "REVCONTROL",
    title,
    "Hello,",
    "",
    ...blocks.map((b) =>
      b.kind === "list"
        ? b.items.map((i, n) => `${n + 1}. ${i}`).join("\n")
        : b.kind === "button"
          ? `${b.label}: ${b.href}`
          : b.text,
    ),
    "",
    ...(copy.signoff ? [copy.signoff] : []),
    "The RevControl team",
    `RevControl by UControl Billing · ${SUPPORT} · revcontrolai.com`,
  ]
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n");
  return { html: copy.preview ? html.replace('<table role="presentation" width="100%"', `<div style="display:none;max-height:0;overflow:hidden">${esc(copy.preview)}</div><table role="presentation" width="100%"`) : html, text: [text, copy.lastLine].filter(Boolean).join("\n\n") };
}

export const REPORT_TIMING = "Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day.";

// Only fixed text and a narrowly validated invitation capability reach outbound mail.
export const EMAIL_NOTICES = {
  call_request_team: ["New booking request", "A booking request was received. Sign in to review it.", "/admin/support"],
  call_booked_practice: ["Your call is booked", "Your RevControl call is booked.", "/app/booking"],
  call_rescheduled_practice: ["Your call was rescheduled", "Your RevControl call was rescheduled.", "/app/booking"],
  call_cancelled_practice: ["Your call was cancelled", "Your RevControl call was cancelled.", "/app/booking"],
  call_booked_team: ["A call was booked", "A practice booked a call.", "/admin/support"],
  call_rescheduled_team: ["A call was rescheduled", "A practice rescheduled a call.", "/admin/support"],
  call_cancelled_team: ["A call was cancelled", "A practice cancelled a call.", "/admin/support"],
  welcome: ["Your RevControl account is ready", "Your RevControl account is now active. Here's how to get the most out of it:", "/app"],
  baa_signed: ["Your agreement was signed", "Your agreement was signed. Sign in to view and download the signed copy.", "/app/baa"],
  upload_problem: ["An upload needs attention", "An upload needs attention. Sign in to review the next steps.", "/app/upload"],
  report_ready: ["Your audit report is ready", "Your audit report is ready. Sign in to view it.", "/app/audits"],
  tier2_report_ready: ["Your documentation audit is ready", "Your documentation audit is ready. Sign in to view it.", "/app/audits"],
  sample_ready: ["Your chart-note list is ready", "Your chart-note list is ready. Sign in to review the requested notes.", "/app/audits"],
  reminder_upload: ["Your audit is waiting for uploads", "Your audit is waiting for uploads. Sign in to continue.", "/app/upload"],
  repeat_audit_declined: ["Your audit request was reviewed", "Your audit request was reviewed. Sign in to view the decision.", "/app"],
  reaudit_due: ["Your re-audit reminder", "A re-audit reminder is available. Sign in to review it.", "/app/audits"],
  invite: ["You've been invited to join RevControl", INVITATION_MESSAGE, "/accept-invite"],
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
  support_ticket_overdue: ["Support ticket overdue", "A support ticket is past its due time. Sign in to review it.", "/admin/support"],
} as const;
export type EmailTemplate = keyof typeof EMAIL_NOTICES;
export const SECURITY_EMAIL_NOTICE = "If this wasn't you, reset your password right away and contact info@revcontrolai.com.";
const EMAIL_ACTIONS: Record<EmailTemplate, string> = {
  call_request_team: "View booking request", call_booked_practice: "View my call", call_rescheduled_practice: "View my call",
  call_cancelled_practice: "Book a new time", call_booked_team: "View upcoming calls", call_rescheduled_team: "View upcoming calls",
  call_cancelled_team: "View upcoming calls", welcome: "Go to my dashboard", baa_signed: "View my agreement",
  upload_problem: "Review uploads", report_ready: "View your report", tier2_report_ready: "View your report",
  sample_ready: "View requested notes", reminder_upload: "Upload billing files", repeat_audit_declined: "View audit request",
  reaudit_due: "View audits", invite: "Accept invitation", security_lockout: "Secure my account",
  mfa_enabled: "Secure my account", mfa_disabled: "Secure my account", mfa_reset: "Secure my account",
  mfa_recovery_used: "Secure my account", password_changed: "Secure my account", admin_alert: "Review alert",
  admin_new_signup: "View signup", appeal_deadline: "View appeals", monitoring_summary: "View monitoring update",
  admin_monitoring_review: "Review monthly audit", support_ticket_overdue: "View support ticket",
};
const BOOKING_TEMPLATE = /^call_(booked|rescheduled|cancelled)_(practice|team)$/;
/** Booking emails add only a fixed-format Eastern time, the one admin meeting link (or the booking phone when none is set) and a screened practice name. */
function bookingMessage(template: string, data: EmailData): string | null {
  const m = BOOKING_TEMPLATE.exec(template);
  if (!m) return null;
  const [, event, who] = m;
  const when = SLOT_TEXT.test(data.booking_when ?? "") ? data.booking_when! : "";
  const link = /^https:\/\/[^\s<>"'\\]{1,290}$/.test(data.booking_link ?? "") ? data.booking_link! : "";
  const rawPractice = (data.booking_practice ?? "").trim();
  const practice = rawPractice && rawPractice.length <= 200 && !/[\r\n<>]/.test(rawPractice) && !looksLikePatientDetails(rawPractice) ? rawPractice : "A practice";
  const at = when || "the scheduled time";
  // Phone numbers come from the booking row (format-checked here); a free-text value never reaches the body.
  const phone = /^\+?[\d ()-]+$/.test(data.booking_phone ?? "") && (data.booking_phone ?? "").replace(/\D/g, "").length >= 7 ? data.booking_phone!.trim() : "";
  if (who === "team") {
    const base = `${practice} ${event === "booked" ? "booked a call for" : event === "rescheduled" ? "moved a call to" : "cancelled the call for"} ${at}. Sign in to see the contact details.`;
    return !link && phone && event !== "cancelled" ? `${base} Phone call: ${phone}.` : base;
  }
  if (event === "cancelled") return `Your RevControl call for ${at} was cancelled. You can book a new time whenever you like.`;
  const lead = event === "booked" ? `Your RevControl call is booked for ${at}.` : `Your RevControl call was moved to ${at}.`;
  const how = link ? `Join with this meeting link: ${link}` : phone ? `Our team will call you at ${phone}.` : "Our team will call you to confirm the time.";
  return `${lead} ${how} Times are in Eastern Time.`;
}
function sanitizeTicketOverdue(data: EmailData) {
  const num = /^TKT-\d{1,10}$/.test(data.ticket_number ?? "") ? data.ticket_number! : "";
  const rawSubj = (data.ticket_subject ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const subj = rawSubj && !looksLikePatientDetails(rawSubj) ? rawSubj : "";
  const due = /^[A-Za-z0-9, :./-]{4,48}$/.test((data.due_at ?? "").trim())
    ? (data.due_at ?? "").trim()
    : "";
  if (!num && !subj && !due) return null;
  const label = num || "Support ticket";
  const subject = `${label} is overdue`;
  const parts = [
    num ? `Ticket: ${num}` : null,
    subj ? `Subject: ${subj}` : null,
    due ? `Due: ${due}` : null,
  ].filter(Boolean);
  return { subject, message: parts.join(" · ") };
}
export function emailNotice(template: string, data: EmailData = {}, base = "https://revcontrolai.com") {
  const notice = EMAIL_NOTICES[template as EmailTemplate];
  if (!notice) throw new Error("EMAIL_TEMPLATE_UNKNOWN");
  const origin = new URL(base);
  if (origin.protocol !== "https:" || origin.username || origin.password) throw new Error("EMAIL_ORIGIN_INVALID");
  const security = template === "password_changed" || template === "security_lockout" || template.startsWith("mfa_");
  const path = security ? "/reset" : template === "invite" && /^\/accept-invite\?token=[0-9a-f]{64}$/i.test(data.path ?? "")
    ? data.path : notice[2];
  const overdue = template === "support_ticket_overdue" ? sanitizeTicketOverdue(data) : null;
  const subject = overdue ? overdue.subject : notice[0];
  const booking = bookingMessage(template, data);
  const message = booking ?? (overdue
    ? overdue.message
    : security
      ? notice[1].replace(/ If this was not you, contact support\./, "")
      : notice[1]);
  return { subject, message, security, action: EMAIL_ACTIONS[template as EmailTemplate], preview: template === "invite" ? "Accept your invitation to get started." : template === "welcome" ? "Your account is active and ready to use." : message, href: `${origin.origin}${path}`, team: template === "call_request_team" || template.endsWith("_team") || template === "support_ticket_overdue" || template.startsWith("admin_") };
}
export function renderEmail(template: string, data: EmailData, base: string, _partner?: PartnerBrand | null): RenderedEmail {
  const notice = emailNotice(template, data, base);
  return { subject: notice.subject, ...layout(template === "welcome" ? "You're all set" : template === "invite" ? "You're invited to RevControl" : notice.subject, [
    { kind: "p", text: notice.message },
    ...(template === "welcome" ? [{ kind: "list" as const, items: EMAIL_ONBOARDING_STEPS }] : []),
    { kind: "button", label: notice.action, href: notice.href },
    ...(notice.security ? [{ kind: "note" as const, text: SECURITY_EMAIL_NOTICE }] : []),
    ...(template === "invite" ? [{ kind: "note" as const, text: `This invitation expires in ${PRACTICE_INVITATION_EXPIRY_SECONDS / 86400} days.` }] : []),
    ...(template === "welcome" ? [{ kind: "p" as const, text: "Questions? We're here to help at info@revcontrolai.com." }] : []),
  ], null, notice.team, { preview: notice.preview, ...(template === "invite" ? { signoff: "Welcome aboard," } : {}) }) };
}

export const EMAIL_TEMPLATES = [
  "call_request_team",
  "call_booked_practice",
  "call_rescheduled_practice",
  "call_cancelled_practice",
  "call_booked_team",
  "call_rescheduled_team",
  "call_cancelled_team",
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
  "support_ticket_overdue",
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
