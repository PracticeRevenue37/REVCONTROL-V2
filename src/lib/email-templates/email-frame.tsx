import type { ReactNode } from "react";
import { Body, Button, Container, Head, Heading, Html, Img, Link, Preview, Section, Text } from "@react-email/components";
import { EMAIL_COLORS as C, EMAIL_LOGO_URL, EMAIL_ONBOARDING_STEPS } from "../email-templates";

/** Fixed notice shell: never accept names, practice details or report data here. */
export function EmailFrame({ title, preview, message, href, action = "Open RevControl", children, expiry, beforeAction, signoff, lastLine }: {
  title: string; preview: string; message: string; href?: string; action?: string; children?: ReactNode; expiry?: string; beforeAction?: ReactNode; signoff?: string; lastLine?: string;
}) {
  return <Html lang="en"><Head><meta name="color-scheme" content="light" /><meta name="supported-color-schemes" content="light" /></Head><Preview>{preview}</Preview>
    <Body style={{ margin: 0, backgroundColor: C.white, fontFamily: "Arial, Helvetica, sans-serif", color: C.ink }}>
      <Section style={{ backgroundColor: C.cream, padding: "32px 12px" }}>
        <Container style={{ width: "100%", maxWidth: "560px", backgroundColor: C.white, borderRadius: "16px", overflow: "hidden" }}>
          <Section style={{ height: "3px", lineHeight: "3px", backgroundColor: C.orange, backgroundImage: `linear-gradient(90deg, ${C.barEnd}, ${C.orange})` }}><Text style={{ margin: 0, fontSize: "1px", lineHeight: "3px" }}>&nbsp;</Text></Section>
          <Section style={{ padding: "28px 24px 32px" }}>
            <Img src={EMAIL_LOGO_URL} alt="RevControl" title="RevControl" width="160" height="20" style={{ display: "block", maxWidth: "100%", height: "auto", marginBottom: "20px" }} />
            <Text style={{ fontSize: "28px", lineHeight: "28px", color: C.asterisk, margin: "0 0 8px" }} aria-hidden="true">✳</Text>
            <Heading style={{ fontSize: "24px", lineHeight: "32px", fontWeight: 700, margin: "0 0 16px", color: C.ink }}>{title}</Heading>
            <Text style={paragraph}>Hello,</Text>
            <Text style={paragraph}>{message}</Text>
            {beforeAction}
            {href && <>
              <Button href={href} style={{ borderRadius: "999px", backgroundColor: C.ink, color: C.white, fontSize: "16px", fontWeight: 600, padding: "14px 28px", margin: "8px 0 18px" }}>{action}</Button>
            </>}
            {expiry && <Text style={{ ...paragraph, fontSize: "14px", padding: "10px 12px", borderRadius: "8px", backgroundColor: C.cream, color: C.muted }}>{expiry}</Text>}
            {children}
            {href && <Text style={{ ...paragraph, fontSize: "13px", color: C.muted, borderTop: `1px solid ${C.line}`, paddingTop: "12px" }}>If the button doesn’t work, copy this link:<br /><Link href={href} style={{ color: C.muted, textDecoration: "underline", overflowWrap: "anywhere", wordBreak: "break-all" }}>{href}</Link></Text>}
            <Text style={{ ...paragraph, margin: "24px 0 0" }}>{signoff && <>{signoff}<br /></>}The RevControl team</Text>
            {lastLine && <Text style={{ ...paragraph, fontSize: "13px", color: C.muted, margin: "16px 0 0" }}>{lastLine}</Text>}
          </Section>
        </Container>
        <Text style={{ maxWidth: "560px", margin: "20px auto 0", textAlign: "center", color: C.muted, fontSize: "12px", lineHeight: "20px" }}>RevControl by UControl Billing · <Link href="mailto:info@revcontrolai.com" style={footerLink}>info@revcontrolai.com</Link> · <Link href="https://revcontrolai.com" style={footerLink}>revcontrolai.com</Link></Text>
      </Section>
    </Body>
  </Html>;
}
export function OnboardingSteps({ heading = false }: { heading?: boolean }) {
  return <>{heading && <Text style={{ ...paragraph, fontWeight: 700 }}>What happens next</Text>}<ol style={{ ...paragraph, paddingLeft: "24px" }}>{EMAIL_ONBOARDING_STEPS.map(step => <li key={step}>{step}</li>)}</ol></>;
}
const paragraph = { fontSize: "16px", lineHeight: "26px", margin: "0 0 16px" };
const footerLink = { color: C.muted, textDecoration: "none" };