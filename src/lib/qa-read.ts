import { supabase } from "./supabase";
import { reportCallError } from "./api";
import { fixedCallCode, sessionRefusal } from "./call-errors";

export type RpcResult = {
  data: unknown;
  error: { code?: string | null; message?: string | null } | null;
  status?: number;
};

export const QA_EMPTY_METRICS = {
  days: 30,
  completed: 0,
  active_seconds: 0,
  decisions: 0,
  accepted: 0,
};

export const QA_EMPTY_AGREEMENT_STATS = {
  by_prompt: [] as {
    prompt_version_id: string;
    version: number;
    encounters: number;
    decisions: number;
    agreement_pct: number | null;
    flagged: boolean;
  }[],
  by_category: [] as { category: string; decisions: number; agreement_pct: number | null }[],
  by_coder: [] as {
    coder: string;
    decisions: number;
    agreement_pct: number | null;
    avg_minutes_per_encounter: number | null;
  }[],
};

/**
 * Read-only loader for QA pages: returns the empty no-data fallback in the UI for empty
 * or failing reads while still logging real RPC failures via reportCallError. Suppresses
 * logging only for truly empty results (null data, PGRST116 0-row responses, or aborted calls),
 * and still enforces auth and permission denials.
 */
export async function loadQaRpc<T>(
  fn: string,
  fallback: T,
  args?: Record<string, unknown>,
  callRpc: (name: string, params: Record<string, unknown>) => Promise<RpcResult> = (name, params) =>
    supabase.rpc(name, params) as unknown as Promise<RpcResult>,
  report: typeof reportCallError = reportCallError,
): Promise<T> {
  let res = await callRpc(fn, args ?? {});
  if (res.error && res.status === 0 && !/abort/i.test(res.error.message ?? "")) {
    res = await callRpc(fn, args ?? {});
  }
  if (!res.error) return res.data == null ? fallback : (res.data as T);
  const { error, status } = res;
  if (sessionRefusal({ code: error.code, status })) {
    throw Object.assign(new Error("Please sign in again"), {
      code: fixedCallCode({ code: error.code, status }, "SESSION_REQUIRED"),
      stage: "rpc",
    });
  }
  if (error.code === "42501") {
    report("rpc", fn, "42501", "rpc");
    throw Object.assign(new Error("Please verify your identity again or try again later."), {
      code: "42501",
      stage: "rpc",
    });
  }
  const fallbackCode = typeof status === "number" && status >= 400 ? `HTTP_${status}` : "RPC_UNCODED";
  const code = fixedCallCode({ code: error.code, status }, fallbackCode);
  const hiddenDisconnect =
    status === 0 && typeof document !== "undefined" && document.visibilityState === "hidden";
  const aborted = status === 0 && (/abort/i.test(error.message ?? "") || hiddenDisconnect);
  if (code === "PGRST116" || aborted) {
    return fallback;
  }
  report("rpc", fn, code, "rpc");
  return fallback;
}