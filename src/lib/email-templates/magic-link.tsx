import { AuthNotice, type AuthNoticeProps } from "./auth-notice";

export const MagicLinkEmail = (props: AuthNoticeProps) => <AuthNotice {...props} kind="magic-link" />;
export default MagicLinkEmail;
