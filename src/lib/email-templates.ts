// Shared branded email layout + every app email (PRD 14.3). Pure and browser-safe so the
// admin preview renders the exact same HTML the server sends. Emails never contain PHI or
// dollar amounts — they link to the secure portal instead.
export type EmailData = Record<string, string | undefined>;
export type RenderedEmail = { subject: string; html: string; text: string };
import { validatedBrand, type PartnerBrand } from "./enterprise";
import { callRequestSchema, callContactDetails } from "./call-requests";
import revcontrolLogo from "../../public/brand/revcontrol-logo.png.asset.json";

const COLORS = {
  ink: "#111111",
  cream: "#F7F2E8",
  orange: "#F26A21",
  body: "#2B2F36",
  muted: "#5B6676",
  line: "#E6DFD2",
};
export const SUPPORT = "support@ucontrolbilling.com";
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

const notYou = {
  kind: "note" as const,
  text: `If this wasn't you, contact ${SUPPORT} right away.`,
};
const NEXT = [
  "Complete your practice profile",
  "Sign the Business Associate Agreement",
  "Upload your payment, charge and A/R reports",
  "Get your free audit report",
];
export const REPORT_TIMING =
  "Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day.";

/** Every template. `base` is the portal origin; paths are fixed per template (never taken from row data). */
export function renderEmail(
  template: string,
  d: EmailData,
  base: string,
  partner?: PartnerBrand | null,
): RenderedEmail {
  // Transactional bodies accept only bounded workflow values, never uploaded or account text.
  if (
    [
      "welcome",
      "baa_signed",
      "upload_problem",
      "report_ready",
      "tier2_report_ready",
      "sample_ready",
      "reminder_upload",
    ].includes(template)
  ) {
    const count = Number(d.count),
      total = Number(d.total);
    d = {
      status: d.status === "needs_mapping" ? "needs_mapping" : "failed",
      ...(Number.isSafeInteger(count) && count > 0 ? { count: String(count) } : {}),
      ...(Number.isSafeInteger(total) && total > 0 ? { total: String(total) } : {}),
      ...(d.follow_up === "true" || String(d.follow_up) === "true" ? { follow_up: "true" } : {}),
    };
  }
  const u = (p: string) => `${base}${p}`;
  const practice = d.practice ?? "your practice";
  const teamOnly = template === "call_request_team" || template.startsWith("admin_");
  const mk = (subject: string, title: string, blocks: Block[]) => ({
    subject,
    ...layout(title, blocks, partner, teamOnly),
  });
  switch (template) {
    case "call_request_team": {
      const fields = [
        "name",
        "practice",
        "email",
        "phone",
        "day",
        "start",
        "end",
        "timezone",
        "topic",
      ];
      const parsed = callRequestSchema.parse(
        Object.fromEntries(fields.map((key) => [key, d[key]])),
      );
      const c = callContactDetails(parsed);
      return mk("New Book a call request", "New call request", [
        {
          kind: "list",
          items: [
            `Business contact: ${c.name}`,
            `Practice: ${c.practice}`,
            `Work email: ${c.email}`,
            `Phone: ${c.phone}`,
            `Preferred: ${c.day}, ${c.start}–${c.end} (${c.timezone})`,
            `Topic: ${c.topic}`,
          ],
        },
        { kind: "button", label: "Open call requests", href: u("/admin/support") },
      ]);
    }
    case "welcome":
      return mk(
        "Welcome to REVCONTROL – your account is ready",
        "Welcome aboard — your account is ready",
        [
          { kind: "p", text: `${d.name ? `Hi ${d.name},` : "Hello,"}` },
          {
            kind: "p",
            text: `Thank you for choosing REVCONTROL by UControl Billing. Your account for ${practice} is confirmed, and our team is glad to have you with us. REVCONTROL reviews your billing reports and shows, in plain words, where revenue may be slipping — so you can recover it.`,
          },
          { kind: "p", text: "Getting your free audit takes four simple steps:" },
          { kind: "list", items: NEXT.slice(0) },
          { kind: "p", text: REPORT_TIMING },
          { kind: "button", label: "Start my setup", href: u("/app") },
          {
            kind: "p",
            text: "Your data is protected: files are stored privately, every access is logged, and emails from us never contain patient information.",
          },
          {
            kind: "note",
            text: `Need a hand? Open the Audit Guide in the portal, or simply reply to this email — our support team at ${SUPPORT} is happy to help.`,
          },
          { kind: "note", text: "Warm regards, The REVCONTROL team at UControl Billing" },
        ],
      );
    case "baa_signed":
      return mk(
        "Your Business Associate Agreement with UControl Billing",
        "Your BAA is signed and approved",
        [
          { kind: "p", text: "Hello," },
          {
            kind: "p",
            text: `Thank you — the Business Associate Agreement between ${practice} and UControl Billing has been signed successfully and is now in effect. This confirms we are approved to securely handle your billing data for your audit.`,
          },
          {
            kind: "p",
            text: "A signed PDF copy of the agreement is attached to this email. Please keep it for your records.",
          },
          {
            kind: "p",
            text: "Next step: upload your payment, charge and A/R reports so we can build your free audit.",
          },
          { kind: "button", label: "Go to upload center", href: u("/app/upload") },
          {
            kind: "note",
            text: "You can also download the signed copy any time from the BAA page or Settings in the portal.",
          },
          { kind: "note", text: "Warm regards, The REVCONTROL team at UControl Billing" },
        ],
      );
    case "upload_problem": {
      if (d.count == null)
        return mk("One of your uploads needs attention", "One of your uploads needs attention", [
          {
            kind: "p",
            text: `We couldn't finish reading ${d.file_label ? `your ${d.file_label} file` : "a file you uploaded"}.`,
          },
          {
            kind: "p",
            text:
              d.status === "needs_mapping"
                ? "Reason: a few columns need to be matched to the fields we expect."
                : "Reason: the file format or contents could not be read.",
          },
          {
            kind: "p",
            text:
              d.status === "needs_mapping"
                ? "How to fix it: open the upload, match the highlighted columns and save."
                : "How to fix it: export the report again as CSV or Excel from your billing system and upload it.",
          },
          { kind: "button", label: "Open upload center", href: u("/app/upload") },
        ]);
      const n = Number(d.count),
        total = Math.max(Number(d.total) || n, n);
      const head =
        total > 1
          ? `${n} of ${total} files in your upload need attention`
          : "One of your uploads needs attention";
      return mk(d.follow_up ? `More upload problems: ${head}` : head, head, [
        {
          kind: "p",
          text: d.follow_up
            ? "More files had problems since our last email. We grouped them here so you get one message."
            : "We couldn't finish reading some files you uploaded. We grouped them into this one message.",
        },
        { kind: "p", text: "The Upload Center shows the reason for each file and how to fix it." },
        { kind: "button", label: "Open upload center", href: u("/app/upload") },
      ]);
    }
    case "report_ready":
      return mk("Your free revenue audit is ready", "Your free revenue audit is ready", [
        {
          kind: "p",
          text: `The audit report for ${practice} is ready to view in the secure portal.`,
        },
        { kind: "button", label: "View my report", href: u("/app/audits") },
        {
          kind: "p",
          text: "Want to walk through the findings together? Book a short review call with our team from the report page.",
        },
      ]);
    case "tier2_report_ready":
      return mk(
        "Your documentation audit report is ready",
        "Your documentation audit report is ready",
        [
          { kind: "p", text: "The coder-verified documentation audit is ready in the portal." },
          { kind: "button", label: "View my report", href: u("/app/audits") },
        ],
      );
    case "sample_ready":
      return mk("Your chart note list is ready", "Your chart note list is ready", [
        {
          kind: "p",
          text: "We picked the encounters for the documentation audit. Please upload the chart note for each one on the list.",
        },
        { kind: "button", label: "See the list", href: u("/app/audits") },
      ]);
    case "reminder_upload":
      return mk("Your free audit is waiting for your reports", "You're one step away", [
        {
          kind: "p",
          text:
            "Upload your payment, charge and A/R reports and we'll build your free audit. " +
            REPORT_TIMING,
        },
        { kind: "button", label: "Upload reports", href: u("/app/upload") },
        {
          kind: "p",
          text: "Not sure which reports to export? We're happy to help — book a guided session from the portal or reply to this email.",
        },
      ]);
    case "repeat_audit_declined":
      return mk("About your free audit request", "About your free audit request", [
        {
          kind: "p",
          text: `Our team reviewed the free audit request for ${practice}. We're not able to run another free audit for this practice right now.`,
        },
        {
          kind: "p",
          text: "Monthly monitoring keeps checking your revenue every month. Reply to this email or open the portal to talk to us.",
        },
        { kind: "button", label: "Open the portal", href: u("/app") },
      ]);
    case "reaudit_due":
      return mk("Time for your 90-day re-audit", "Time for your 90-day re-audit", [
        {
          kind: "p",
          text: "It has been 90 days since your documentation audit. A re-audit shows how much has improved.",
        },
        { kind: "button", label: "Start the re-audit", href: u("/app/audits") },
      ]);
    case "invite":
      return mk("Welcome to Revlens: activate your account", "Welcome to Revlens", [
        { kind: "p", text: d.first_name?.trim() ? `Hello ${d.first_name.trim().split(/\s+/)[0]},` : "Hello," },
        {
          kind: "p",
          text: `${d.inviter ?? "A colleague"} invited you to join ${practice}.`,
        },
        { kind: "p", text: "Revlens is UControl Billing's revenue cycle audit platform. It reviews claims, payments and A/R to show where revenue is being missed and what to do next." },
        { kind: "button", label: "Activate your account", href: u(d.path && /^\/accept-invite\?token=[0-9a-f]{64}$/i.test(d.path) ? d.path : "/accept-invite") },
        { kind: "note", text: d.expires_at ? `This invitation expires at ${d.expires_at}.` : "This invitation expires in 7 days." },
        { kind: "p", text: "For your security, Revlens emails never contain patient information." },
        { kind: "p", text: "Questions? Contact support@ucontrolbilling.com." },
        { kind: "p", text: "Welcome aboard, The UControl Billing team" },
      ]);
    case "security_lockout":
      return mk("Review your account security", "Review your account security", [
        {
          kind: "p",
          text: "We noticed several failed sign-in attempts and paused sign-in for a short time.",
        },
        { kind: "button", label: "Reset my password", href: u("/reset") },
        notYou,
      ]);
    case "mfa_enabled":
      return mk("Two-step sign-in was turned on", "Two-step sign-in was turned on", [
        {
          kind: "p",
          text: "Two-step sign-in is now on for your account. You'll enter a code from your authenticator app when you sign in.",
        },
        notYou,
      ]);
    case "mfa_disabled":
      return mk("Two-step sign-in was turned off", "Two-step sign-in was turned off", [
        { kind: "p", text: "Two-step sign-in was turned off for your account." },
        { kind: "button", label: "Review security settings", href: u("/app/settings") },
        notYou,
      ]);
    case "mfa_reset":
      return mk("Your two-step sign-in was reset", "Your two-step sign-in was reset", [
        {
          kind: "p",
          text: "An administrator reset two-step sign-in on your account. You'll set it up again next time you sign in.",
        },
        { kind: "button", label: "Sign in", href: u("/login") },
        notYou,
      ]);
    case "mfa_recovery_used":
      return mk("A recovery code was used on your account", "A recovery code was used", [
        { kind: "p", text: "A recovery code was just used to sign in to your account." },
        { kind: "button", label: "Sign in", href: u("/login") },
        notYou,
      ]);
    case "password_changed":
      return mk("Your password was changed", "Your password was changed", [
        { kind: "p", text: "The password for your REVCONTROL account was just changed." },
        notYou,
      ]);
    case "admin_alert":
      return mk(
        `Admin alert: ${d.title ?? "action needed"}`,
        `Admin alert: ${d.title ?? "action needed"}`,
        [
          { kind: "p", text: d.message ?? "An item needs your attention." },
          { kind: "button", label: "Open admin", href: u("/admin") },
        ],
      );
    case "appeal_deadline":
      return mk("Appeal deadlines are coming up", "Appeal deadlines in the next 7 days", [
        {
          kind: "p",
          text: `${Number(d.count ?? 0) || "Some"} open appeal${Number(d.count) === 1 ? " has its" : "s have their"} deadline within the next 7 days.`,
        },
        { kind: "button", label: "Open dashboard", href: u("/app") },
      ]);
    case "monitoring_summary":
      return mk("Your monthly revenue check is ready", "Your monthly revenue check is ready", [
        {
          kind: "p",
          text: `This month's monitoring update for ${practice} is ready in the secure portal: trends for the last 12 months and any changes that need attention.`,
        },
        { kind: "button", label: "View my trends", href: u("/app/trends") },
        {
          kind: "note",
          text: "For your privacy this email contains no patient details or figures.",
        },
      ]);
    case "admin_monitoring_review":
      return mk(
        d.reminder
          ? "Reminder: a monthly audit is still waiting for review"
          : "A monthly audit is waiting for review",
        d.reminder
          ? "A monthly audit has waited more than 2 business days"
          : "A monthly audit is waiting for review",
        [
          {
            kind: "p",
            text: d.reminder
              ? "A monthly audit has been waiting for staff review for more than 2 business days. The practice will not see it until it is published."
              : "A monthly audit was held for staff review instead of publishing automatically. The reason is shown in the review queue.",
          },
          { kind: "button", label: "Open the review queue", href: u("/admin/exclusions") },
          { kind: "note", text: "This email contains no patient details or figures." },
        ],
      );
    case "admin_new_signup":
      return mk("New practice signup on REVCONTROL", "A new practice signed up", [
        {
          kind: "p",
          text: "A new practice just created an account. Details are in the admin portal.",
        },
        { kind: "button", label: "Open organizations", href: u("/admin/orgs") },
      ]);
    default:
      return mk("Update from your audit portal", "Update from your audit portal", [
        { kind: "button", label: "Open the portal", href: u("/app") },
      ]);
  }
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
