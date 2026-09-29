import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// User's existing Supabase project (publishable key is safe in client code).
const EXTERNAL_SUPABASE_URL = "https://rudjofkhwrvtsblbxoba.supabase.co";
const EXTERNAL_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_yadcpb3R5mI8mf9Euq1JEw_Nc7OFbnh";

let client: SupabaseClient | null = null;

export function getExternalSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(EXTERNAL_SUPABASE_URL, EXTERNAL_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: "rcm-external-auth" },
    });
  }
  return client;
}
