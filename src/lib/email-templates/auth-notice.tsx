import { Body, Button, Container, Head, Heading, Html, Preview, Text } from "@react-email/components";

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
const notices = {
  signup: ["Confirm your signup", "Confirm your email address to finish signing up."],
  invite: ["Your RevControl invitation", "You have been invited to RevControl. Open the secure link to continue."],
  "magic-link": ["Your RevControl login link", "Use the secure link to sign in."],
  recovery: ["Reset your RevControl password", "A password reset was requested. Use the secure link to choose a new password."],
  "email-change": ["Confirm your email change", "An email change was requested. Use the secure link to confirm it."],
  reauthentication: ["Your RevControl verification code", "Use this code to confirm your identity."],
} as const;
export function AuthNotice({ kind, confirmationUrl, token }: AuthNoticeProps & { kind: keyof typeof notices }) {
  const [title, message] = notices[kind];
  const url = confirmationUrl ? new URL(confirmationUrl) : null;
  if (url && (url.protocol !== "https:" || url.username || url.password)) throw new Error("AUTH_EMAIL_LINK_INVALID");
  const code = token && /^\d{6,8}$/.test(token) ? token : "";
  return <Html lang="en"><Head /><Preview>{title}</Preview>
    <Body style={{ backgroundColor: "#ffffff", color: "#111111", fontFamily: "Arial, sans-serif" }}>
      <Container style={{ padding: "28px", maxWidth: "600px" }}>
        <Heading style={{ fontSize: "24px" }}>RevControl</Heading>
        <Heading style={{ fontSize: "20px" }}>{title}</Heading>
        <Text>{message}</Text>
        {kind === "reauthentication" ? <Text style={{ fontSize: "24px" }}>{code}</Text> :
          <Button href={url?.href ?? "https://revcontrolai.com/login"} style={{ backgroundColor: "#111111", color: "#ffffff", padding: "12px 20px", borderRadius: "4px" }}>Continue securely</Button>}
        <Text>If you did not request this, ignore this message and contact info@revcontrolai.com.</Text>
      </Container>
    </Body>
  </Html>;
}