// Worker for admin file removal: runs queued jobs (one DB transaction each) then cleans storage after commit.
// Service credential only. Never repeats the database removal; storage retries back off in the database.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Obj = { bucket: string; path: string; done: boolean };

export async function tick(db: SupabaseClient) {
  const out = { removed: 0, blocked: 0, storage: 0 };
  const { data: queued } = await db.from("file_deletion_jobs").select("id").eq("status", "queued").order("created_at").limit(1);
  for (const j of queued ?? []) {
    const { data } = await db.rpc("file_removal_execute", { p_job: j.id });
    if (data === "removed") out.removed++; else if (data === "blocked") out.blocked++;
  }
  const { data: pending } = await db.from("file_deletion_jobs").select("id,storage_objects")
    .eq("status", "storage_pending").lte("storage_next_at", new Date().toISOString()).limit(5);
  for (const j of pending ?? []) {
    const done: string[] = [];
    for (const o of (j.storage_objects as Obj[]).filter((o) => !o.done)) {
      const { error } = await db.storage.from(o.bucket).remove([o.path]);
      // Supabase returns no error for an already-missing object, so retries are safe.
      if (!error) done.push(o.path);
    }
    await db.rpc("file_removal_storage_result", { p_job: j.id, p_done_paths: done });
    out.storage++;
  }
  return out;
}

export function getHandler() {
  return async (req: Request) => {
    const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!key || token !== key) return Response.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    const db = createClient(process.env["SUPABASE_URL"]!, key, { auth: { persistSession: false } });
    try { return Response.json(await tick(db)); }
    catch { return Response.json({ code: "FILE_REMOVAL_FAILED" }, { status: 500 }); }
  };
}
