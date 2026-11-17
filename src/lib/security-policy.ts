export const PASSWORD_MIN_LENGTH = 12;
export const ABSOLUTE_SESSION_MS = 12 * 60 * 60_000;
export const STEP_UP_MS = 5 * 60_000;
export const requiresInternalMfa = (role: string | undefined) =>
  ["admin", "coder", "sales"].includes(role ?? "");
export const validNewPassword = (password: string) =>
  password.length >= PASSWORD_MIN_LENGTH && password.length <= 128;
export const sessionExpired = (started: number, now: number) =>
  now - started >= ABSOLUTE_SESSION_MS;
export const recentVerification = (verified: number, now: number) =>
  verified <= now && now - verified < STEP_UP_MS;
export const loginProtection = (failures: number) => ({
  captcha: failures >= 5,
  locked: failures >= 10,
  delaySeconds: failures >= 5 ? Math.min(60, 2 ** (failures - 4)) : 0,
});
/** Sign-in wait after N wrong attempts (mirrors SQL security_login_wait). -1 = locked until an admin unlocks. */
export const LOGIN_LOCK_FAILURES = 10;
export function loginWait(failures: number): number {
  if (failures >= LOGIN_LOCK_FAILURES) return -1;
  if (failures >= 7) return 900;
  return ({ 3: 60, 5: 120, 6: 180 } as Record<number, number>)[failures] ?? 0;
}
/** "5:54" countdown text. */
export function formatWait(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
/** Message and countdown come from the same remaining seconds, so they always agree. */
export function waitMessage(seconds: number): string {
  const m = Math.max(1, Math.ceil(Math.max(0, seconds) / 60));
  return `Too many attempts. Please wait ${m} minute${m === 1 ? "" : "s"} and try again.`;
}
export const LOCKED_MESSAGE =
  'Too many attempts. Sign-in is locked for your security. Use "Forgot password?" or "Email me a sign-in link", or contact support.';
/** Errors in a row before a failed session check counts as ended (~1 minute at 15s polling). */
export const SESSION_CHECK_MAX_ERRORS = 4;
/** One session-validity poll: a brief error retries; only a real "no" or repeated errors sign out. */
export function sessionCheckStep(errors: number, result: { error: boolean; valid: boolean }) {
  if (result.error) {
    const next = errors + 1;
    return { errors: next, signOut: next >= SESSION_CHECK_MAX_ERRORS };
  }
  return { errors: 0, signOut: !result.valid };
}
/** Automatic sign-outs end only this browser's session; the Sign out button ends all of them. */
export type SignOutScope = "global" | "local";
export const AUTO_SIGN_OUT_SCOPE: SignOutScope = "local";
