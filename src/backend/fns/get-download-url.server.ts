// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: get-download-url                           (PRD 13.2, 15)
// Streams an uploaded file after a live access check and logs the access.
//   { file_id }
// Only users who may see PHI for that org (practice users, assigned coders, admins).
// =====================================================================
import { createClient } from "@supabase/supabase-js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
               "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: u } = await userDb.auth.getUser(token);
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  let fileId: string | undefined;
  try { fileId = (await req.json()).file_id; } catch { return json({ error: "Invalid body" }, 400); }
  // RLS: files are visible only to users who may see PHI for the org
  const { data: file } = await userDb.from("files").select("id,org_id,storage_path,original_name,validation_status,status").eq("id", fileId ?? "").maybeSingle();
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  if (!file) {
    // RLS reflects current membership, so a file that exists but is no longer visible means access was removed.
    const { data: exists } = await db.from("files").select("id").eq("id", fileId ?? "").maybeSingle();
    return exists ? json({ error: "Access removed" }, 403) : json({ error: "File not found" }, 404);
  }
  if (file.validation_status !== 'validated' || file.status === 'quarantined') return json({ error: 'File is not available for download.' }, 403);
  const logged = await db.from("audit_log").insert({ actor_id: u.user.id, org_id: file.org_id, action: "download_file", entity: "files", entity_id: file.id });
  if (logged.error) return json({ error: 'Download unavailable.' }, 503);
  // Stream the bytes after the live check instead of handing out a reusable signed link.
  const blob = await db.storage.from("uploads").download(file.storage_path);
  if (blob.error || !blob.data) return json({ error: "Download unavailable." }, 503);
  const name = String(file.original_name ?? "file").replace(/[^\w.\-]+/g, "_").slice(-120) || "file";
  return new Response(blob.data, { headers: { ...CORS, "Content-Type": "application/octet-stream", "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="${name}"` } });
});
