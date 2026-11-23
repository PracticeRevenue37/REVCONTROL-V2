import { AuthNotice, type AuthNoticeProps } from "./auth-notice";

export const EmailChangeEmail = (props: AuthNoticeProps) => <AuthNotice {...props} kind="email-change" />;
export default EmailChangeEmail;
