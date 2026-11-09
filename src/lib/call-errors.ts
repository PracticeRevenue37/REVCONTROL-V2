export type CallStage = "rpc" | "transport" | "response" | "input" | "query" | "server";
const appCodes = new Set([
  "BAD_INPUT",
  "DEPENDENCY_UNAVAILABLE",
  "INTERNAL_ERROR",
  "SESSION_REQUIRED",
  "APP_ERROR",
  "RPC_UNCODED",
  "UNKNOWN",
]);
export function fixedCallCode(error: { code?: unknown; status?: unknown }, fallback: string) {
  const code = typeof error.code === "string" ? error.code : "";
  return /^[0-9A-Z]{5}$/.test(code) ||
    /^PGRST\d{3}$/.test(code) ||
    /^HTTP_[1-5]\d{2}$/.test(code) ||
    appCodes.has(code)
    ? code
    : fallback;
}
export function sessionRefusal(error: { code?: unknown; status?: unknown }) {
  return (
    error.status === 401 ||
    ["PGRST301", "PGRST302", "PGRST303", "SESSION_REQUIRED"].includes(String(error.code))
  );
}
