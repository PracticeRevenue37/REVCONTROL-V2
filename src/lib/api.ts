import { supabase } from "./supabase";
import { ensureStepUp, securityRequest, type VerificationOptions } from "./security-client";
import { fixedCallCode, sessionRefusal, type CallStage } from "./call-errors";
import { ENTERPRISE_AVAILABLE } from "./enterprise";

/** Human-friendly error text from Supabase / Postgres errors. */
export function errorText(e: unknown): string {
  if (!e) return "Something went wrong";
  if (typeof e === "string") return e;
  const m = (e as { message?: string }).message ?? String(e);
  return m.replace(/^.*?ERROR:\s*/, "");
}

/** Fire-and-forget: records only the call name and error code (server adds time + org). Never the message. */
export function reportCallError(
  source: "rpc" | "service" | "test",
  fn: string,
  code: string,
  stage: CallStage = "rpc",
) {
  void supabase.auth
    .getSession()
    .then(({ data: s }) => {
      const token = s.session?.access_token;
      if (!token) return;
      return fetch("/api/public/rpc-error", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ source, fn, stage, code: fixedCallCode({ code }, "UNKNOWN") }),
      });
    })
    .catch(() => {
      /* reporting must never break the page */
    });
}

export const planLimitText = (msg: string) => msg.replace(/^.*?PLAN_LIMIT:\s*/s, "");

const FIXED_UPLOAD_REFUSALS = new Set([
  "Only practice users can upload files",
  "Please sign the BAA before uploading any files",
  "Uploads open soon — our team will contact you to schedule your audit.",
  "Files over 50 MB are not accepted",
  "Daily upload limit reached — try again tomorrow or contact support",
  "This upload has expired. Please start the upload again.",
  "This upload is larger than planned. Please start the upload again.",
]);
const isKnownUploadRefusal = (msg: string) =>
  FIXED_UPLOAD_REFUSALS.has(msg) ||
  /^You can upload up to \d+ files at a time\. Split the rest into another upload\.$/.test(msg) ||
  /^One upload can be up to \d+ MB in total\. Split the rest into another upload\.$/.test(msg);

/** Friendly text for private storage upload failures without exposing raw RLS policy wording. */
export function storageUploadError(e: unknown): string {
  const text = errorText(e);
  if (/row-level security|permission denied|not authorized|unauthorized/i.test(text))
    return "Upload unavailable. Check the BAA and practice upload permissions.";
  return text;
}

/** Call a Postgres function (RLS / security definer checks run on the server). */
export async function rpc<T = unknown>(
  fn: string,
  args?: Record<string, unknown>,
  verification?: VerificationOptions,
): Promise<T> {
  if (!ENTERPRISE_AVAILABLE && fn === "enterprise_brand") return null as T;
  if (!ENTERPRISE_AVAILABLE && fn.startsWith("enterprise_")) throw Object.assign(new Error("Groups & partners is unavailable."), { code: "ENTERPRISE_DISABLED" });
  if (
    [
      "contract_activate",
      "contract_set_benchmark",
      "scrub_set_policy",
      "scrub_connection_purpose",
      "delete_file",
      "archive_uploaded_file",
      "replace_uploaded_files",
      "admin_set_user_role",
      "admin_set_setting",
      "admin_set_setting_reviewed",
      "admin_set_org_test",
      "admin_set_upload_limits",
      "report_appeal_list",
      "security_revoke_other_sessions",
      "admin_reverse_exclusion_confirmation",
      "admin_cancel_tier2_request",
    ].includes(fn)
  )
    await ensureStepUp(verification);
  const { data, error, status } = await supabase.rpc(fn, args ?? {});
  if (error?.code === "P0402")
    throw new Error(
      'This feature is not included in your plan. Open "Unlock more" to see the options.',
    );
  // Plan limits carry a fixed, plain-language message written by the database (no data values).
  if (error?.code === "P0403") throw new Error(planLimitText(error.message));
  if (error && sessionRefusal({ code: error.code, status }))
    throw Object.assign(new Error("Please sign in again"), {
      code: fixedCallCode({ code: error.code, status }, "SESSION_REQUIRED"),
      stage: "rpc",
    });
  const fallbackCode = typeof status === "number" && status >= 400 ? `HTTP_${status}` : "RPC_UNCODED";
  const code = error ? fixedCallCode({ code: error.code, status }, fallbackCode) : "";
  const aborted = !!error && status === 0 && /abort/i.test(error.message ?? "");
  if (error && !aborted) reportCallError("rpc", fn, code, "rpc");
  if (error)
    throw Object.assign(
      new Error(
        fn === "admin_activate_prompt" && error.code === "P0001" &&
        [
          "Regression required: E/M 90% and procedures 95%, complete current fixture",
          "Create a new prompt version instead of editing",
        ].includes(error.message)
          ? error.message
          : ["start_upload_batch", "register_file", "register_scrub_file"].includes(fn) &&
              error.code === "P0001" &&
              isKnownUploadRefusal(error.message)
            ? error.message
          : error.code === "42501"
          ? "Please verify your identity again or try again later."
          : "Could not complete this request. Please try again.",
      ),
      { code, stage: "rpc" },
    );
  return data as T;
}

async function call(fn: string, body: Record<string, unknown>): Promise<Response> {
  if (!ENTERPRISE_AVAILABLE && fn === "enterprise") return Response.json(body.action === "overview" ? { accounts: [] } : { error: "Groups & partners is unavailable.", code: "ENTERPRISE_DISABLED" }, { status: body.action === "overview" ? 200 : 503 });
  if (
    ["get-download-url", "manage-users", "staging-data"].includes(fn) ||
    (fn === "enterprise" &&
      ["configure", "key-create", "key-revoke"].includes(String(body.action))) ||
    (fn === "contracts" && ["save", "export", "localities"].includes(String(body.action))) ||
    (fn === "claim-scrubber" && body?.action === "export") ||
    (fn === "baa-download" && !["store", "details"].includes(String(body?.action))) ||
    (fn === "appeals" && body?.action === "download")
  )
    await ensureStepUp();
  const { data: s } = await supabase.auth.getSession();
  const token = s.session?.access_token;
  try {
    return await fetch(`/api/public/fn/${fn}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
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
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  const err = data && typeof data === "object" ? (data as { error?: string }).error : undefined;
  const details =
    data && typeof data === "object" ? (data as { code?: unknown; stage?: unknown }) : {};
  const code = fixedCallCode(details, res.ok ? "APP_ERROR" : `HTTP_${res.status}`);
  const stage: CallStage = ["input", "query", "server"].includes(String(details.stage))
    ? (details.stage as CallStage)
    : "response";
  if (sessionRefusal({ code, status: res.status }))
    throw Object.assign(new Error("Please sign in again"), { code, stage });
  if (!res.ok || err) reportCallError("service", fn, code, stage);
  if (!res.ok || err)
    throw Object.assign(new Error(err ?? `Request failed (${res.status})`), { code, stage });
  return data as T;
}

/** Opens a protected file: the server checks access live, then returns a 60-second link used immediately. */
export async function downloadProtected(
  fn: string,
  body: Record<string, unknown>,
  fileName: string,
) {
  const { url } = await invoke<{ url: string }>(fn, body);
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noreferrer";
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export const safeFileName = (name: string) => name.replace(/[^\w.-]+/g, "_").slice(-120);

/** Opens a server-checked upload batch (file count, total size and daily limit) before anything is stored. */
export const startUploadBatch = (files: File[]) =>
  rpc<string>("start_upload_batch", {
    p_files: files.length,
    p_bytes: files.reduce((n, f) => n + f.size, 0),
  });

/** Upload into the batch folder, register the file, then wait while the practice queue reads it (one file at a time). */
export async function uploadAndParse(
  orgId: string,
  file: File,
  reportType: string,
  batchId: string,
) {
  await securityRequest("upload");
  const path = `${orgId}/${batchId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const up = await supabase.storage.from("uploads").upload(path, file, { upsert: false });
  if (up.error) throw new Error(storageUploadError(up.error));
  let fileId: string;
  try {
    fileId = await rpc<string>("register_file", {
      p_storage_path: path,
      p_original_name: file.name,
      p_report_type: reportType,
      p_size_bytes: file.size,
    });
  } catch (error) {
    await supabase.storage.from("uploads").remove([path]);
    throw error;
  }
  // shortcut: polls up to ~11 min (stuck files fail at 10 min server-side); status is shown from the files table.
  for (let i = 0; i < 220; i++) {
    const r = await invoke<{ status: string }>("parse-file", { file_id: fileId }).catch(() => null);
    if (r && r.status !== "queued") break;
    await new Promise((res) => setTimeout(res, 3000));
  }
  return fileId;
}
