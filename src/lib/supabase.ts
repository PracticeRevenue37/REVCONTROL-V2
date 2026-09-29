import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The practice's own Supabase project. The publishable key is safe in client code.
const SUPABASE_URL = "https://rudjofkhwrvtsblbxoba.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_yadcpb3R5mI8mf9Euq1JEw_Nc7OFbnh";

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!client) {
    const isBrowser = typeof window !== "undefined";
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: isBrowser,
        autoRefreshToken: isBrowser,
        detectSessionInUrl: isBrowser,
        storageKey: "rcm-audit-auth",
      },
    });
  }
  return client;
}

// Lazy proxy so importing this module during server rendering is safe.
export const supabase = new Proxy({} as SupabaseClient, {
  get(_, prop, receiver) {
    return Reflect.get(getClient(), prop, receiver);
  },
});
