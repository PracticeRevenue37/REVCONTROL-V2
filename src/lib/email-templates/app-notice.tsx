import { emailNotice, PRACTICE_INVITATION_EXPIRY_SECONDS, type EmailTemplate } from "../email-templates";
import { EmailFrame, OnboardingSteps } from "./email-frame";
import { Text } from "@react-email/components";

export function AppNotice({ template, path }: { template: EmailTemplate; path?: string }) {
  const notice = emailNotice(template, path ? { path } : {});
  return <EmailFrame title={template === "welcome" ? "You're all set" : template === "invite" ? "You're invited to RevControl" : notice.subject} preview={notice.preview} message={notice.message} href={notice.href} action={template === "invite" ? "Accept invitation" : template === "welcome" ? "Go to my dashboard" : "Log in"}
    {...(template === "invite" ? { expiry: `This invitation expires in ${PRACTICE_INVITATION_EXPIRY_SECONDS / 86400} days.`, signoff: "Welcome aboard," } : {})}
    {...(template === "welcome" ? { beforeAction: <OnboardingSteps /> } : {})}>
    {template === "welcome" && <Text>Questions? We're here to help at info@revcontrolai.com.</Text>}
  </EmailFrame>;
}