import { Body, Button, Container, Head, Heading, Html, Preview, Text } from "@react-email/components";
import type { TemplateEntry } from "./registry";

// No recipient/account data is rendered: this test creates no invitation or practice access.
function InvitationTest() {
  return (
    <Html lang="en">
      <Head />
      <Preview>RevControl invitation delivery test</Preview>
      <Body style={page}>
        <Container style={content}>
          <Heading>RevControl</Heading>
          <Text>Hello,</Text>
          <Text>This is your requested test invitation email. No account or practice access has been created.</Text>
          <Button href="https://revcontrolai.com/login" style={action}>Open RevControl login</Button>
          <Text>This message contains no patient information, claim numbers, account numbers, report contents or attachments.</Text>
          <Text>Questions? Contact info@revcontrolai.com.</Text>
        </Container>
      </Body>
    </Html>
  );
}

export const template = {
  component: InvitationTest,
  subject: "[Test] RevControl invitation",
  displayName: "PHI-free invitation delivery test",
  previewData: {},
  to: "revlensucontrolbilling+notifytest@gmail.com",
} satisfies TemplateEntry;

const page = { backgroundColor: "#ffffff", color: "#111111", fontFamily: "Arial, sans-serif" };
const content = { padding: "24px", maxWidth: "600px" };
const action = { backgroundColor: "#111111", color: "#ffffff", padding: "12px 20px", borderRadius: "4px" };