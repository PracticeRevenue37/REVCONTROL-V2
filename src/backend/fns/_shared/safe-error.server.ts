// Shared PHI-safe error handling for Edge Functions.
// Rule: raw error text (database, parser, storage, network, provider) is NEVER
// logged, stored or returned. Only a fixed code + fixed message + non-PHI ids.
// Code format: /^[A-Z][A-Z_]{2,40}$/  e.g. ENGINE_FAILED

export const SAFE_CODES = {
  ENGINE_FAILED: "The check could not finish.",
  DATABASE_OPERATION_FAILED: "A database step could not finish.",
  REFERENCE_DATA_MISSING: "Required reference data is not loaded.",
  TIMEOUT: "The step took too long and was stopped.",
  ENGINE_TIMEOUT: "Stopped after 5 minutes (database query cancelled).",
  DEPENDENCY_UNAVAILABLE: "An outside service was not available.",
  VALIDATION_FAILED: "The request was not valid.",
  NOT_SIGNED_IN: "Please sign in again.",
  FORBIDDEN: "You don't have permission for this action.",
  ADMIN_ONLY: "This action is available to administrators only.",
  NOT_FOUND: "Audit not found.",
  ALREADY_RUNNING: "This audit is already running.",
  NOTE_REQUIRED: "A change note is required.",
  INVALID_STATE: "This audit can't do that right now.",
  INTERNAL_ERROR: "Something went wrong. Please contact support.",
} as const;

export type SafeCode = keyof typeof SAFE_CODES;
export const SAFE_CODE_RE = /^[A-Z][A-Z_]{2,40}$/;

/** Map a Postgres SQLSTATE (non-sensitive) to a safe code. Never inspects message text. */
export function codeForSqlState(state?: string | null): SafeCode {
  if (!state) return "DATABASE_OPERATION_FAILED";
  if (state === "57014") return "TIMEOUT";
  if (state === "42P01" || state === "42883") return "REFERENCE_DATA_MISSING";
  if (state.startsWith("22") || state.startsWith("23")) return "VALIDATION_FAILED";
  if (state.startsWith("08")) return "DEPENDENCY_UNAVAILABLE";
  // Keep the 5-character SQLSTATE (no message text) so generic failures stay diagnosable.
  safeLog("DATABASE_OPERATION_FAILED", "sqlstate", { state });
  return "DATABASE_OPERATION_FAILED";
}

const UUID = /^[0-9a-f-]{36}$/i;
/** Log a safe event. meta may only contain uuids, safe codes, short enum-like words and numbers. */
export function safeLog(
  code: SafeCode | "OK",
  step: string,
  meta: Record<string, string | number | null | undefined> = {},
) {
  const clean: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (typeof v === "number") clean[k] = v;
    else if (typeof v === "string" && (UUID.test(v) || /^[a-z0-9_]{1,40}$/i.test(v))) clean[k] = v;
  }
  const line = JSON.stringify({
    code,
    step: /^[a-z0-9_:-]{1,40}$/i.test(step) ? step : "step",
    ...clean,
  });
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  (code === "OK" ? console.log : console.error)(line);
}

export function safeBody(code: SafeCode, extra: Record<string, unknown> = {}) {
  return { code, error: SAFE_CODES[code], ...extra };
}
