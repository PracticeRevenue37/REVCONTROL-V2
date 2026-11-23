import { Text } from "@react-email/components";
import { EmailFrame, OnboardingSteps } from "./email-frame";
import { EMAIL_COLORS as C, INVITATION_MESSAGE } from "../email-templates";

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
  signup: ["Welcome to RevControl - please confirm your email", "Thank you for signing up. RevControl gives your practice a clear picture of its revenue cycle: where claims are denied, underpaid or delayed, and exactly what to do to recover that revenue.", "One quick step to activate your account.", "Activate my account"],
  invite: ["You've been invited to join RevControl", INVITATION_MESSAGE, "Accept your invitation to get started.", "Accept invitation"],
  "magic-link": ["Your RevControl login link", "Use the secure link to sign in.", "Your requested secure login link is ready.", "Sign in securely"],
  recovery: ["Reset your password", "A password reset was requested. Use the secure link to choose a new password.", "Choose a new password using your secure reset link.", "Reset password"],
  "email-change": ["Confirm your new email", "An email change was requested. Use the secure link to confirm it.", "Confirm the email change you requested for RevControl.", "Confirm email"],
  reauthentication: ["Your verification code", "Use this code to confirm your identity.", "Confirm your identity to complete your requested action.", "Verify identity"],
} as const;
export function AuthNotice({ kind, confirmationUrl, token }: AuthNoticeProps & { kind: keyof typeof AUTH_NOTICES }) {
  const [title, message, preview, action] = AUTH_NOTICES[kind];
  const url = confirmationUrl ? new URL(confirmationUrl) : null;
  if (url && (url.protocol !== "https:" || url.username || url.password)) throw new Error("AUTH_EMAIL_LINK_INVALID");
  const code = token && /^\d{6,8}$/.test(token) ? token : "";
  const onboarding = kind === "signup" || kind === "invite";
  return <EmailFrame title={kind === "signup" ? "Welcome to RevControl" : kind === "invite" ? "You're invited to RevControl" : title} preview={preview} message={message} action={action}
    expiry={`This ${kind === "reauthentication" ? "code" : "link"} expires in ${AUTH_EMAIL_OTP_EXPIRY_SECONDS / 3600} hour.`}
    {...(onboarding ? { signoff: "Welcome aboard," } : {})}
    {...(kind === "signup" ? { beforeAction: <Text>Please confirm your email address to activate your account.</Text>, lastLine: "If you didn't create a RevControl account, you can safely ignore this email." } : {})}
    {...(kind === "reauthentication" ? { beforeAction: <Text style={{ fontSize: "28px", lineHeight: "36px", fontWeight: 700, color: C.ink }}>{code}</Text> } : {})}
    {...(kind !== "reauthentication" ? { href: url?.href ?? "https://revcontrolai.com/login" } : {})}>
      {kind === "signup" ? <><OnboardingSteps heading /><Text>Need help getting started? Contact us at info@revcontrolai.com and we'll be glad to help.</Text></> : <Text style={{ fontSize: "14px", lineHeight: "22px", color: C.muted }}>If you didn't request this, ignore this message and contact info@revcontrolai.com.</Text>}
    </EmailFrame>;
}