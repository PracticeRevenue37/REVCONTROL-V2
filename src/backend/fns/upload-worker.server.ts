import type { SupabaseClient } from "@supabase/supabase-js";
import { processFile, safeParseFailureCode } from "./parse-file.server";

/** Advance one persisted upload; terminal status statement triggers wake the next file. */
export async function advanceUpload(db: SupabaseClient) {
  const claim = await db.rpc("claim_next_background_upload");
  if (claim.error?.code === "PGRST202") return { status: "not_installed" };
  if (claim.error) {
    console.error("UPLOAD_QUEUE_CLAIM_FAILED");
    return { status: "failed" };
  }
  const fileId = claim.data as string | null;
  if (!fileId) return { status: "idle" };
  let status = "failed";
  try {
    status = (await processFile(db, fileId, true)).status;
  } catch (e) {
    const code = safeParseFailureCode(e);
    console.error("UPLOAD_QUEUE_PROCESS_FAILED");
    const failed = await db.from("files").update({
      status: "failed",
      error: {
        ...(code ? { code } : {}),
        message: "We couldn't read this file. Please check the export and try again.",
      },
    }).eq("id", fileId);
    if (failed.error) console.error("UPLOAD_QUEUE_STATUS_FAILED");
  }
  const refreshed = await db.rpc("upload_refresh_archive", { p_file: fileId });
  if (refreshed.error) console.error("UPLOAD_QUEUE_SUMMARY_FAILED");
  return { status };
}