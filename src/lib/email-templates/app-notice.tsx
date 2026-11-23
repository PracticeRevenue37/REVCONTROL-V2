import { emailNotice, type EmailTemplate } from "../email-templates";
import { EmailFrame } from "./email-frame";

export function AppNotice({ template, path }: { template: EmailTemplate; path?: string }) {
  const notice = emailNotice(template, path ? { path } : {});
  return <EmailFrame title={template === "welcome" ? "Welcome to RevControl" : notice.subject} preview={notice.message} message={notice.message} href={notice.href} action={template === "invite" ? "Accept invitation" : "Log in"} />;
}