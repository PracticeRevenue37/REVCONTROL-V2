import { supabase } from "@/lib/supabase";

/** Fire-and-forget CRM sync. Never blocks, never throws. */
export function syncCrm() {
  try {
    supabase.functions.invoke("crm-sync").catch(() => {});
  } catch {
    /* ignore */
  }
}
