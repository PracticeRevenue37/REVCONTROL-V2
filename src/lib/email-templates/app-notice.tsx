import { emailNotice, PRACTICE_INVITATION_EXPIRY_SECONDS, SECURITY_EMAIL_NOTICE, type EmailTemplate } from "../email-templates";
import { EmailFrame, OnboardingSteps } from "./email-frame";
import { Text } from "@react-email/components";

export function AppNotice({
  template,
  path,
  ticket_number,
  ticket_subject,
  due_at,
}: {
  template: EmailTemplate;
  path?: string;
  ticket_number?: string;
  ticket_subject?: string;
  due_at?: string;
}) {
  const notice = emailNotice(template, {
    ...(path ? { path } : {}),
    ...(ticket_number ? { ticket_number } : {}),
    ...(ticket_subject ? { ticket_subject } : {}),
    ...(due_at ? { due_at } : {}),
  });
  return <EmailFrame title={template === "welcome" ? "You're all set" : template === "invite" ? "You're invited to RevControl" : notice.subject} preview={notice.preview} message={notice.message} href={notice.href} action={notice.action}
    {...(template === "invite" ? { expiry: `This invitation expires in ${PRACTICE_INVITATION_EXPIRY_SECONDS / 86400} days.`, signoff: "Welcome aboard," } : {})}
    {...(template === "welcome" ? { beforeAction: <OnboardingSteps /> } : {})}>
    {template === "welcome" && <Text>Questions? We're here to help at info@revcontrolai.com.</Text>}
    {notice.security && <Text>{SECURITY_EMAIL_NOTICE}</Text>}
  </EmailFrame>;
}