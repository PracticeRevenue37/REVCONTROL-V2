// Admin-only one-time export of the private uploads bucket for the backend move.
// POST { action: "status" } -> { enabled, files, bytes }   (counts only)
// POST { action: "export" } -> application/zip with files at their exact paths + manifest.json (path, size, sha256)
// Off unless MIGRATION_FILE_EXPORT=on. Requires admin, verified session and fresh step-up. Logs counts only.
import { zipSync } from "fflate";
import { authenticatedSecurity } from "./_shared/security.server";

const BUCKET = "uploads";
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const exportEnabled = () => process.env["MIGRATION_FILE_EXPORT"] === "on";

type Entry = { path: string; size: number };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function listAll(storage: any, prefix = ""): Promise<Entry[]> {
  const out: Entry[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.from(BUCKET).list(prefix, { limit: 1000, offset });
    if (error) throw new Error("LIST_FAILED");
    for (const o of data ?? []) {
      const path = prefix ? `${prefix}/${o.name}` : o.name;
      if (o.id === null) out.push(...(await listAll(storage, path))); // folder
      else out.push({ path, size: Number(o.metadata?.size ?? 0) });
    }
    if ((data ?? []).length < 1000) return out;
  }
}

const sha256 = async (b: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (x) => x.toString(16).padStart(2, "0")).join("");

export async function handleStorageExport(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  const { data: isAdmin } = await auth.db.rpc("is_admin");
  if (!isAdmin) return reply({ error: "Not allowed." }, 403);
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  if (!exportEnabled())
    return reply(body.action === "status" ? { enabled: false } : { error: "File export is turned off.", code: "EXPORT_OFF" }, body.action === "status" ? 200 : 403);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const storage = supabaseAdmin.storage;
  if (body.action === "status") {
    const all = await listAll(storage).catch(() => null);
    if (!all) return reply({ error: "Could not read storage." }, 502);
    return reply({ enabled: true, files: all.length, bytes: all.reduce((s, e) => s + e.size, 0) });
  }
  if (body.action !== "export") return reply({ error: "Unknown action." }, 400);
  const { error: stepErr } = await auth.db.rpc("security_require_step_up");
  if (stepErr) return reply({ error: "Please verify your identity again.", code: "STEP_UP_REQUIRED" }, 403);
  const all = await listAll(storage).catch(() => null);
  if (!all) return reply({ error: "Could not read storage." }, 502);
  const files: Record<string, Uint8Array> = {};
  const manifest: { path: string; size: number; sha256: string }[] = [];
  for (const e of all) {
    const { data, error } = await storage.from(BUCKET).download(e.path);
    // never ship a partial copy: one failed file fails the whole export
    if (error || !data) return reply({ error: "A file could not be read; nothing was exported.", code: "READ_FAILED" }, 502);
    const bytes = new Uint8Array(await data.arrayBuffer());
    files[`${BUCKET}/${e.path}`] = bytes;
    manifest.push({ path: e.path, size: bytes.length, sha256: await sha256(bytes) });
  }
  files["manifest.json"] = new TextEncoder().encode(JSON.stringify({ bucket: BUCKET, count: manifest.length, files: manifest }, null, 2));
  const zip = zipSync(files, { level: 0 });
  await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    action: `storage_export:${BUCKET}:${manifest.length}`,
    entity: "storage",
  });
  console.log(JSON.stringify({ fn: "storage-export", files: manifest.length }));
  return new Response(zip as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="uploads-export.zip"`,
      "Cache-Control": "no-store",
    },
  });
}

export const getHandler = () => handleStorageExport;
