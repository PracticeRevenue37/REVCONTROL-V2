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

export const planLimitText = (msg: string) => {
  const text = msg.replace(/^.*?PLAN_LIMIT:\s*/s, "");
  return /^Your Free Audit plan includes 0 appeal letters a month(?:,|\.)/.test(text)
    ? "Appeal letters aren't included in the Free Audit plan. Talk to us to upgrade."
    : text;
};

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
  if (/^(?:The resource already exists|Resource already exists|Duplicate)$/.test(text))
    return "This file is already uploaded";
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
      "admin_set_payer_deadlines_0186",
      "appeal_letter_source_0186",
      "security_revoke_other_sessions",
      "admin_reverse_exclusion_confirmation",
      "admin_cancel_tier2_request",
      "admin_save_billing_plans",
    ].includes(fn)
  )
    await ensureStepUp(verification);
  const { data, error, status } = await supabase.rpc(fn, args ?? {});
  // Retry once on transient transport drops (status 0) for safe read-only checklist polls.
  let finalData = data;
  let finalError = error;
  let finalStatus = status;
  if (
    fn === "upload_checklist" &&
    finalError &&
    finalStatus === 0 &&
    !/abort/i.test(finalError.message ?? "") &&
    (typeof document === "undefined" || document.visibilityState === "visible")
  ) {
    await new Promise((r) => setTimeout(r, 200));
    const retry = await supabase.rpc(fn, args ?? {});
    finalData = retry.data;
    finalError = retry.error;
    finalStatus = retry.status;
  }
  if (finalError?.code === "P0402")
    throw new Error(
      'This feature is not included in your plan. Open "Unlock more" to see the options.',
    );
  // Plan limits carry a fixed, plain-language message written by the database (no data values).
  if (finalError?.code === "P0403") throw new Error(planLimitText(finalError.message));
  if (finalError && sessionRefusal({ code: finalError.code, status: finalStatus }))
    throw Object.assign(new Error("Please sign in again"), {
      code: fixedCallCode({ code: finalError.code, status: finalStatus }, "SESSION_REQUIRED"),
      stage: "rpc",
    });
  const fallbackCode =
    typeof finalStatus === "number" && finalStatus >= 400 ? `HTTP_${finalStatus}` : "RPC_UNCODED";
  const code = finalError
    ? fixedCallCode({ code: finalError.code, status: finalStatus }, fallbackCode)
    : "";
  const hiddenDisconnect =
    finalStatus === 0 && typeof document !== "undefined" && document.visibilityState === "hidden";
  const aborted =
    !!finalError &&
    finalStatus === 0 &&
    (/abort/i.test(finalError.message ?? "") || hiddenDisconnect);
  if (finalError && !aborted) reportCallError("rpc", fn, code, "rpc");
  if (finalError)
    throw Object.assign(
      new Error(
        fn === "admin_activate_prompt" && finalError.code === "P0001" &&
        [
          "Regression required: E/M 90% and procedures 95%, complete current fixture",
          "Create a new prompt version instead of editing",
        ].includes(finalError.message)
          ? finalError.message
          : ["start_upload_batch", "register_file", "register_scrub_file"].includes(fn) &&
              finalError.code === "P0001" &&
              isKnownUploadRefusal(finalError.message)
            ? finalError.message
          : fn === "register_file" && finalError.code === "P0001" &&
              /^(Same file already uploaded|File already uploaded|This file is already uploaded)$/.test(finalError.message)
            ? "This file is already uploaded"
          : finalError.code === "42501"
          ? "Please verify your identity again or try again later."
          : "Could not complete this request. Please try again.",
      ),
      { code, stage: "rpc" },
    );
  return finalData as T;
}

export async function call(fn: string, body: Record<string, unknown>): Promise<Response> {
  if (!ENTERPRISE_AVAILABLE && fn === "enterprise") return Response.json(body.action === "overview" ? { accounts: [] } : { error: "Groups & partners is unavailable.", code: "ENTERPRISE_DISABLED" }, { status: body.action === "overview" ? 200 : 503 });
  if (
    ["get-download-url", "manage-users", "staging-data"].includes(fn) ||
    (fn === "enterprise" &&
      ["configure", "key-create", "key-revoke"].includes(String(body.action))) ||
    (fn === "contracts" && ["save", "export", "localities"].includes(String(body.action))) ||
    (fn === "claim-scrubber" && body?.action === "export") ||
    (fn === "baa-download" && !["store", "details"].includes(String(body?.action))) ||
    (fn === "appeals" && ["download", "readiness", "get_letter"].includes(String(body?.action)))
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

/** User-facing message for upload/parse 429 responses. */
export function uploadLimitMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Upload limit reached, try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** Returns remaining backoff seconds when an error is an HTTP 429 rate limit, else null. */
export function rateLimitSeconds(err: unknown, fallbackSeconds = 60): number | null {
  if (!err || typeof err !== "object") return null;
  const e = err as { status?: number; code?: string; retryAfterSeconds?: number };
  if (e.status !== 429 && e.code !== "HTTP_429") return null;
  return typeof e.retryAfterSeconds === "number" && e.retryAfterSeconds > 0
    ? e.retryAfterSeconds
    : fallbackSeconds;
}

/** Poll the files table only while at least one file is still queued/parsing and not backed off. */
export function shouldPollUploads(
  rows: { status: string; error?: unknown }[],
  busyCount: number,
  rateLimited: boolean,
): boolean {
  if (rateLimited) return false;
  return (
    busyCount > 0 ||
    rows.some(
      (f) => ["parsing", "quarantined"].includes(f.status) || (f.status === "uploaded" && !f.error),
    )
  );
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
    data && typeof data === "object"
      ? (data as { code?: unknown; stage?: unknown; retry_after_seconds?: unknown })
      : {};
  const uploadBusy = fn === "parse-file" && res.status === 409 &&
    data !== null && typeof data === "object" && "status" in data && data.status === "busy";
  const code = fixedCallCode(details, res.ok ? "APP_ERROR" : `HTTP_${res.status}`);
  const stage: CallStage = ["input", "query", "server"].includes(String(details.stage))
    ? (details.stage as CallStage)
    : "response";
  const headerRetry = Number(res.headers.get("Retry-After"));
  const retryAfterSeconds =
    typeof details.retry_after_seconds === "number" && details.retry_after_seconds > 0
      ? details.retry_after_seconds
      : Number.isFinite(headerRetry) && headerRetry > 0
        ? headerRetry
        : undefined;
  if (sessionRefusal({ code, status: res.status }))
    throw Object.assign(new Error("Please sign in again"), { code, stage });
  if (!res.ok || err) reportCallError("service", fn, code, stage);
  if (!res.ok || err) {
    const msg =
      res.status === 429 && fn === "parse-file" && (!err || err === "Please try again later.")
        ? uploadLimitMessage(retryAfterSeconds ?? 60)
        : uploadBusy ? "Another file is being read — try again in a minute."
        : planLimitText(err ?? `Request failed (${res.status})`);
    throw Object.assign(new Error(msg), {
      code,
      stage,
      status: res.status,
      ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
    });
  }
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

/** Upload into the batch folder, register the file, then wake the practice upload queue once. */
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
  // Status updates come from reading the files table; never poll the rate-limited parse-file endpoint.
  await invoke<{ status: string }>("parse-file", { file_id: fileId });
  return fileId;
}
