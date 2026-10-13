export const PASSWORD_MIN_LENGTH = 12;
export const ABSOLUTE_SESSION_MS = 12 * 60 * 60_000;
export const STEP_UP_MS = 5 * 60_000;
export const requiresInternalMfa = (role: string | undefined) => ['admin', 'coder', 'sales'].includes(role ?? '');
export const validNewPassword = (password: string) => password.length >= PASSWORD_MIN_LENGTH && password.length <= 128;
export const sessionExpired = (started: number, now: number) => now - started >= ABSOLUTE_SESSION_MS;
export const recentVerification = (verified: number, now: number) => verified <= now && now - verified < STEP_UP_MS;
export const loginProtection = (failures: number) => ({ captcha: failures >= 5, locked: failures >= 10, delaySeconds: failures >= 5 ? Math.min(60, 2 ** (failures - 4)) : 0 });