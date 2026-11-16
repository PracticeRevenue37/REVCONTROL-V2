/** Only fixed provider codes cross the admin boundary; response bodies are never shown. */
export function aiConnectionMessage(code: string): string {
  const messages: Record<string, string> = {
    OK: "OK — Claude accepted the connection test.",
    NO_KEY: "No Anthropic key is set. Add it securely in Project Settings → Secrets.",
    NO_ACTIVE_PROMPT:
      "No active prompt model is available. Check the active prompt before testing again.",
    HTTP_401: "Anthropic rejected the key. Replace it securely in Project Settings → Secrets.",
    HTTP_403: "Anthropic denied access. Check permissions on the BAA-covered account.",
    HTTP_402: "Anthropic billing needs attention. Check the account balance and billing settings.",
    HTTP_400:
      "Anthropic rejected the test request. Ask for the model request settings to be checked.",
    HTTP_404: "This Claude model is unavailable to the account. Check model access with Anthropic.",
    HTTP_429: "Anthropic is limiting requests. Wait before testing again.",
    HTTP_529: "Anthropic is busy. Wait before testing again.",
    TIMEOUT: "The connection test timed out. Check Anthropic status before testing again.",
    NETWORK: "Could not reach Anthropic. Check the connection and Anthropic status.",
  };
  return (
    messages[code] ??
    "Anthropic could not complete the test. Check its service status before testing again."
  );
}
/** Summary format test: result code is always shown so admins can match it to report failures. */
export function aiSummaryTestMessage(code: string): string {
  const messages: Record<string, string> = {
    OK: "Claude returned a valid summary in the required format.",
    SUMMARY_TRUNCATED: "The summary reply was cut off before it finished.",
    SUMMARY_EXTRA_TEXT: "Claude answered in plain text instead of the required format.",
    SUMMARY_FIELDS_INVALID: "The summary reply was missing fields or had the wrong shape.",
    SUMMARY_NO_TOOL: "Claude did not return the required summary format.",
    SCHEMA_INVALID: "The summary reply could not be read.",
    NUMBER_CHECK_FAILED: "The summary used an unsupported number or omitted the required total.",
  };
  return `Summary test: ${code} — ${messages[code] ?? aiConnectionMessage(code)}`;
}
/** Connection checks prove connectivity, not chart-review accuracy. */
export function aiOutcome(row: { action: string; at: string | null }) {
  if (!row.at || !Number.isFinite(Date.parse(row.at))) return null;
  if (/^ops:ai_(narrative|chart_review):(ok|failed)(:|$)/.test(row.action))
    return { at: row.at, ok: row.action.split(":")[2] === "ok", connectionTest: false };
  if (row.action.startsWith("admin_ai_connection_test:"))
    return { at: row.at, ok: row.action === "admin_ai_connection_test:OK", connectionTest: true };
  return null;
}
/** Configuration is not connectivity; only completed direct-AI outcomes count. */
export function directAiStatus(
  configured: boolean,
  events: { at: string; ok: boolean; connectionTest?: boolean }[] | null,
  errors = 0,
) {
  if (!configured) return "not_configured" as const;
  if (events === null) return "unavailable" as const;
  const latest = [...events].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  if (errors > 0 && !latest?.connectionTest) return "error" as const;
  if (!latest) return "no_calls" as const;
  return latest.ok ? ("connected" as const) : ("error" as const);
}
