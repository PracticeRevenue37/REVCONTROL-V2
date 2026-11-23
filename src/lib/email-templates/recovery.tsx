import { AuthNotice, type AuthNoticeProps } from "./auth-notice";

export const RecoveryEmail = (props: AuthNoticeProps) => <AuthNotice {...props} kind="recovery" />;
export default RecoveryEmail;
