import type { SupabaseClient } from "@supabase/supabase-js";
/** Direct-provider execution and probes use the same active immutable prompt row. No model fallback. */
export async function activePrompt(db: SupabaseClient, task: "chart_review" | "narrative") {
  const { data, error } = await db
    .from("prompt_versions")
    .select("id,version,body,model")
    .eq("task", task)
    .eq("is_active", true)
    .maybeSingle();
  return !error && data && typeof data.model === "string" && data.model.trim()
    ? (data as { id: string; version: number; body: string; model: string })
    : null;
}
/** Model used through the Lovable AI gateway (Audit Guide + appeal letters). Must match the 'ai.gateway_models' default in the retirement migration. */
export const GATEWAY_MODEL = "claude-sonnet-5";
