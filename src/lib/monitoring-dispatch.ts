type RpcOutcome = { data: unknown; error: { code?: string; message?: string } | null };
export type MonitoringDispatch = { status: "not_due" | "busy" | "already_completed" | "completed" | "not installed" | "failed"; runs?: number; code?: string };

/** Missing endpoint only; an installed function's missing dependency remains a failure. */
export async function dispatchMonitoring(rpc: () => PromiseLike<RpcOutcome>): Promise<MonitoringDispatch> {
  try {
    const { data, error } = await rpc();
    if (error) {
      if (error.code === "PGRST202" && /function public\.monitoring_dispatch_due(?:\(|\s)/.test(error.message ?? "")) return { status: "not installed" };
      return { status: "failed", code: "MONITORING_DISPATCH_FAILED" };
    }
    if (!data || typeof data !== "object") return { status: "failed", code: "MONITORING_RESULT_INVALID" };
    const value = data as { status?: unknown; runs?: unknown };
    if (value.status === "not_due" || value.status === "busy" || value.status === "already_completed") return { status: value.status };
    if (value.status === "completed" && typeof value.runs === "number" && Number.isSafeInteger(value.runs) && value.runs >= 0) return { status: "completed", runs: value.runs };
    return { status: "failed", code: "MONITORING_RESULT_INVALID" };
  } catch { return { status: "failed", code: "MONITORING_DISPATCH_FAILED" }; }
}