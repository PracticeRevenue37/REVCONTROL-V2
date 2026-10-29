import { supabase } from "./supabase";
import { ensureStepUp, securityRequest } from "./security-client";

/** Human-friendly error text from Supabase / Postgres errors. */
export function errorText(e: unknown): string {
  if (!e) return "Something went wrong";
  if (typeof e === "string") return e;
  const m = (e as { message?: string }).message ?? String(e);
  return m.replace(/^.*?ERROR:\s*/, "");
}

/** Call a Postgres function (RLS / security definer checks run on the server). */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (["contract_activate", "contract_set_benchmark", "scrub_set_policy", "scrub_connection_purpose", "delete_file", "admin_set_user_role", "admin_set_setting", "admin_set_org_test", "report_appeal_list", "security_revoke_other_sessions"].includes(fn)) await ensureStepUp();
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) throw new Error(error.code === '42501' ? 'Please verify your identity again or try again later.' : 'Could not complete this request. Please try again.');
  return data as T;
}

async function call(fn: string, body: Record<string, unknown>): Promise<Response> {
  if (["get-download-url", "manage-users", "staging-data"].includes(fn) || (fn === 'enterprise' && ['configure','key-create','key-revoke'].includes(String(body.action))) || (fn === 'contracts' && ['save','export','localities'].includes(String(body.action))) || (fn === "claim-scrubber" && body?.action === "export") || (fn === "baa-download" && body?.action !== "store") || (fn === "appeals" && body?.action === "download")) await ensureStepUp();
  const { data: s } = await supabase.auth.getSession();
  const token = s.session?.access_token;
  try {
    return await fetch(`/api/public/fn/${fn}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new Error(`the "${fn}" service is not available on the server right now`);
  }
}

/** Call a backend service (served by this app) with the signed-in user's token. */
export async function invoke<T = unknown>(fn: string, body: Record<string, unknown>): Promise<T> {
  const res = await call(fn, body);
  let data: unknown = null;
  try { data = await res.json(); } catch { /* empty body */ }
  const err = data && typeof data === "object" ? (data as { error?: string }).error : undefined;
  if (!res.ok || err) throw new Error(err ?? `Request failed (${res.status})`);
  return data as T;
}

/** Downloads a protected file: the server re-checks access on every open, so no reusable link exists. */
export async function downloadProtected(fn: string, body: Record<string, unknown>, fallbackName: string) {
  const res = await call(fn, body);
  if (!res.ok) {
    const err = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
    throw new Error(err ?? `Request failed (${res.status})`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a"); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const safeFileName = (name: string) => name.replace(/[^\w.\-]+/g, "_").slice(-120);

/** Upload to the private per-org folder, then register the file and start parsing. */
export async function uploadAndParse(orgId: string, file: File, reportType: string) {
  await securityRequest('upload');
  const path = `${orgId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const up = await supabase.storage.from("uploads").upload(path, file, { upsert: false });
  if (up.error) throw new Error(errorText(up.error));
  const fileId = await rpc<string>("register_file", {
    p_storage_path: path, p_original_name: file.name, p_report_type: reportType, p_size_bytes: file.size,
  });
  await invoke("parse-file", { file_id: fileId }).catch(() => null);   // status is shown from the files table
  return fileId;
}
