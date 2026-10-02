import { supabase } from "./supabase";

/** Human-friendly error text from Supabase / Postgres errors. */
export function errorText(e: unknown): string {
  if (!e) return "Something went wrong";
  if (typeof e === "string") return e;
  const m = (e as { message?: string }).message ?? String(e);
  return m.replace(/^.*?ERROR:\s*/, "");
}

/** Call a Postgres function (RLS / security definer checks run on the server). */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) throw new Error(errorText(error));
  return data as T;
}

/** Call an Edge Function with the signed-in user's token. */
export async function invoke<T = unknown>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    // Network-level failure (service not deployed / unreachable): say so plainly.
    if ((error as { name?: string }).name === "FunctionsFetchError") {
      throw new Error(`the "${fn}" service is not available on the server right now`);
    }
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") msg = (await ctx.json()).error ?? msg;
    } catch { /* keep original message */ }
    throw new Error(msg);
  }
  if (data && typeof data === "object" && "error" in (data as Record<string, unknown>) && (data as { error?: string }).error) {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}

export const safeFileName = (name: string) => name.replace(/[^\w.\-]+/g, "_").slice(-120);

/** Upload to the private per-org folder, then register the file and start parsing. */
export async function uploadAndParse(orgId: string, file: File, reportType: string) {
  const path = `${orgId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const up = await supabase.storage.from("uploads").upload(path, file, { upsert: false });
  if (up.error) throw new Error(errorText(up.error));
  const fileId = await rpc<string>("register_file", {
    p_storage_path: path, p_original_name: file.name, p_report_type: reportType, p_size_bytes: file.size,
  });
  await invoke("parse-file", { file_id: fileId }).catch(() => null);   // status is shown from the files table
  return fileId;
}
