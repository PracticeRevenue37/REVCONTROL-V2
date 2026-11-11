import type { SupabaseClient } from "@supabase/supabase-js";
import { aiFailureCode } from "@/lib/ai-output";

/** One row per transport attempt, including retries; never stores request/response text. */
export function summaryUsageFetch(db: SupabaseClient, fetcher: typeof fetch, model: string, promptVersion: number, runId?: string): typeof fetch {
  return async (input, init) => {
    const started = Date.now();
    const id = crypto.randomUUID();
    const reserved = await db.from("ai_summary_calls").insert({ id, run_id: runId ?? null, model, prompt_version: promptVersion, started_at: new Date(started).toISOString() });
    if (reserved.error) throw new Error("USAGE_WRITE_FAILED");
    let response: Response;
    try { response = await fetcher(input, init); }
    catch (error) {
      const saved = await db.from("ai_summary_calls").update({ status: "failed", finished_at: new Date().toISOString(), duration_ms: Date.now() - started, error_code: aiFailureCode(error) }).eq("id", id);
      if (saved.error) throw new Error("USAGE_WRITE_FAILED");
      throw error;
    }
    let tokens: { input_tokens: number; output_tokens: number } | null = null;
    if (response.ok) {
      try {
        const usage = (await response.clone().json()).usage;
        if (Number.isSafeInteger(usage?.input_tokens) && usage.input_tokens >= 0 && Number.isSafeInteger(usage?.output_tokens) && usage.output_tokens >= 0)
          tokens = { input_tokens: usage.input_tokens, output_tokens: usage.output_tokens };
      } catch { /* Missing usage stays unknown, never zero. */ }
    }
    const saved = await db.from("ai_summary_calls").update({ status: response.ok ? "response" : "failed", finished_at: new Date().toISOString(), duration_ms: Date.now() - started, http_status: response.status, input_tokens: tokens?.input_tokens ?? null, output_tokens: tokens?.output_tokens ?? null, error_code: response.ok ? null : `HTTP_${response.status}` }).eq("id", id);
    if (saved.error) throw new Error("USAGE_WRITE_FAILED");
    return response;
  };
}