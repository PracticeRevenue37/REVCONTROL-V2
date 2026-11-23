import { Text } from "@react-email/components";
import { EmailFrame } from "./email-frame";

// Confirmed hosted setting; update together when Email OTP expiration changes.
export const AUTH_EMAIL_OTP_EXPIRY_SECONDS = 3600;

export interface AuthNoticeProps {
  siteName?: string;
  siteUrl?: string;
  recipient?: string;
  confirmationUrl?: string;
  oldEmail?: string;
  email?: string;
  newEmail?: string;
  token?: string;
}
export const AUTH_NOTICES = {
  signup: ["Confirm your email", "Confirm your email address to finish signing up.", "Finish setting up your RevControl account.", "Confirm email"],
  invite: ["Your RevControl invitation", "You have been invited to RevControl. Open the secure link to continue.", "Accept your secure invitation to RevControl.", "Accept invitation"],
  "magic-link": ["Your RevControl login link", "Use the secure link to sign in.", "Your requested secure login link is ready.", "Log in"],
  recovery: ["Reset your password", "A password reset was requested. Use the secure link to choose a new password.", "Choose a new password using your secure reset link.", "Reset password"],
  "email-change": ["Confirm your new email", "An email change was requested. Use the secure link to confirm it.", "Confirm the email change you requested for RevControl.", "Confirm email"],
  reauthentication: ["Your verification code", "Use this code to confirm your identity.", "Confirm your identity to complete your requested action.", "Verify identity"],
} as const;
export function AuthNotice({ kind, confirmationUrl, token }: AuthNoticeProps & { kind: keyof typeof AUTH_NOTICES }) {
  const [title, message, preview, action] = AUTH_NOTICES[kind];
  const url = confirmationUrl ? new URL(confirmationUrl) : null;
  if (url && (url.protocol !== "https:" || url.username || url.password)) throw new Error("AUTH_EMAIL_LINK_INVALID");
  const code = token && /^\d{6,8}$/.test(token) ? token : "";
  return <EmailFrame title={title} preview={preview} message={message} action={action}
    expiry={`This ${kind === "reauthentication" ? "code" : "link"} expires in ${AUTH_EMAIL_OTP_EXPIRY_SECONDS / 3600} hour and can only be used once.`}
    {...(kind !== "reauthentication" ? { href: url?.href ?? "https://revcontrolai.com/login" } : {})}>
      {kind === "reauthentication" && <Text style={{ fontSize: "28px", lineHeight: "36px", fontWeight: 700, color: "#171717" }}>{code}</Text>}
      <Text style={{ fontSize: "14px", lineHeight: "22px", color: "#5B6676" }}>If you did not request this, ignore this message and contact info@revcontrolai.com.</Text>
    </EmailFrame>;
}