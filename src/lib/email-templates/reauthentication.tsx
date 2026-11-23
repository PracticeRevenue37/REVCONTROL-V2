import { AuthNotice, type AuthNoticeProps } from "./auth-notice";

export const ReauthenticationEmail = (props: AuthNoticeProps) => <AuthNotice {...props} kind="reauthentication" />;
export default ReauthenticationEmail;
