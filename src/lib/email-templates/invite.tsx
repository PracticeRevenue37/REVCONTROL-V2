import { AuthNotice, type AuthNoticeProps } from "./auth-notice";

export const InviteEmail = (props: AuthNoticeProps) => <AuthNotice {...props} kind="invite" />;
export default InviteEmail;
