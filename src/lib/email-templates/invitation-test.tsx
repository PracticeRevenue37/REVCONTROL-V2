import type { TemplateEntry } from "./registry";
import { EmailFrame } from "./email-frame";

// No recipient/account data is rendered: this test creates no invitation or practice access.
function InvitationTest() {
  return <EmailFrame title="Your test invitation" preview="Your requested RevControl invitation delivery test." message="This is your requested test invitation email. No account or practice access has been created." href="https://revcontrolai.com/login" />;
}

export const template = {
  component: InvitationTest,
  subject: "[Test] RevControl invitation",
  displayName: "PHI-free invitation delivery test",
  previewData: {},
  to: "revlensucontrolbilling+notifytest@gmail.com",
} satisfies TemplateEntry;
