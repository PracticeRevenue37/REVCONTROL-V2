import { Body, Button, Container, Head, Heading, Html, Preview, Text } from "@react-email/components";
import { emailNotice, type EmailTemplate } from "../email-templates";

export function AppNotice({ template, path }: { template: EmailTemplate; path?: string }) {
  const notice = emailNotice(template, path ? { path } : {});
  return <Html lang="en"><Head /><Preview>{notice.subject}</Preview>
    <Body style={{ backgroundColor: "#ffffff", color: "#111111", fontFamily: "Arial, sans-serif" }}>
      <Container style={{ maxWidth: "600px", padding: "28px" }}>
        <Heading style={{ fontSize: "24px" }}>RevControl</Heading>
        <Heading style={{ fontSize: "20px" }}>{notice.subject}</Heading>
        <Text>{notice.message}</Text>
        <Button href={notice.href} style={{ backgroundColor: "#111111", color: "#ffffff", padding: "12px 20px", borderRadius: "4px" }}>
          {template === "invite" ? "Open invitation" : "Sign in to view"}
        </Button>
        <Text>Questions? Contact info@revcontrolai.com.</Text>
      </Container>
    </Body>
  </Html>;
}