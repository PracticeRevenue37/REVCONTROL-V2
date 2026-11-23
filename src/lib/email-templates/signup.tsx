import { AuthNotice, type AuthNoticeProps } from "./auth-notice";

export const SignupEmail = (props: AuthNoticeProps) => <AuthNotice {...props} kind="signup" />;
export default SignupEmail;
