// Environment configuration (PRD 16.2/16.3). Every environment-specific value is
// read from configuration; nothing environment-specific is hard-coded in src/.
// Unset APP_ENV means "production" so the live site keeps today's behaviour.
export type AppEnv = "development" | "staging" | "production";

export function parseAppEnv(v: string | undefined | null): AppEnv {
  const s = (v ?? "").trim().toLowerCase();
  return s === "development" || s === "staging" ? s : "production";
}
export const isProductionEnv = (e: AppEnv) => e === "production";

const vite = import.meta.env as Record<string, string | undefined>;

/** Browser-visible configuration (VITE_* values only — never secrets). */
export const APP_ENV: AppEnv = parseAppEnv(vite.VITE_APP_ENV);
export const IS_PRODUCTION = isProductionEnv(APP_ENV);
export const APP_BASE_URL = (vite.VITE_APP_BASE_URL ?? "").replace(/\/$/, "");
export const SENTRY_DSN = vite.VITE_SENTRY_DSN ?? "";

/** Absolute canonical URL for a path, from APP_BASE_URL configuration. */
export const canonical = (path: string) => `${APP_BASE_URL}${path}`;

/** Server-side environment. Call only inside a server handler (reads process.env at request time). */
export function serverAppEnv(): AppEnv {
  return parseAppEnv(typeof process !== "undefined" ? process.env["APP_ENV"] : undefined);
}
