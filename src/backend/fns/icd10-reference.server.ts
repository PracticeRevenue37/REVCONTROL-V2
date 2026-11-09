import type { SupabaseClient } from "@supabase/supabase-js";
import { ICD10_RELEASES, parseIcd10Order, type Icd10Release } from "@/lib/icd10-releases";

/** All rows stay isolated behind loading status until database completeness checks succeed. */
export async function stageIcd10Release(
  db: SupabaseClient,
  release: Icd10Release,
  bytes: Uint8Array,
) {
  const spec = ICD10_RELEASES[release];
  const rows = parseIcd10Order(new TextDecoder().decode(bytes));
  if (rows.length !== spec.rows || rows.filter((row) => row.billable).length !== spec.billable)
    throw new Error("ICD10_RELEASE_INCOMPLETE");
  const checksum = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes).buffer)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const begin = await db.rpc("icd10_release_begin", { p_release: release, p_checksum: checksum });
  if (begin.error) throw new Error("ICD10_RESERVE_FAILED");
  let id: string = release;
  if (!begin.data) {
    // An active release with no recorded checksum is reloaded under a separate id and swapped in on activation.
    const reload = await db.rpc("icd10_release_begin_reload", {
      p_release: release,
      p_checksum: checksum,
    });
    if (reload.error) throw new Error("ICD10_RESERVE_FAILED");
    if (!reload.data)
      return {
        dataset: "icd10",
        version: release,
        rows: rows.length,
        checksum,
        alreadyActive: true,
      };
    id = reload.data as string;
  }
  try {
    const path = `icd10/${id}/${checksum}`;
    for (let offset = 0; offset < rows.length; offset += 5000) {
      const part = rows.slice(offset, offset + 5000);
      const write = await db.storage
        .from("reference")
        .upload(
          `${path}/${offset}.json`,
          new Blob([JSON.stringify(part)], { type: "application/json" }),
          { upsert: true },
        );
      if (write.error) throw new Error("ICD10_STAGE_FILE_FAILED");
    }
    const ready = await db.rpc("icd10_release_ready", { p_release: id, p_path: path });
    if (ready.error) throw new Error("ICD10_READY_FAILED");
    return { dataset: "icd10", version: id, rows: rows.length, checksum, status: "queued" };
  } catch (error) {
    await db.rpc("icd10_release_fail", { p_release: id });
    throw error;
  }
}

export async function advanceIcd10(db: SupabaseClient) {
  const claim = await db.rpc("icd10_release_claim");
  if (claim.error) throw new Error("ICD10_CLAIM_FAILED");
  const run = claim.data;
  if (!run) return null;
  try {
    if (Date.now() - Date.parse(run.started_at) > 7200000) throw new Error("ICD10_IMPORT_TIMEOUT");
    if (run.processed_rows >= run.expected_rows) {
      const activate = await db.rpc("icd10_release_activate", { p_release: run.id });
      if (activate.error) throw new Error("ICD10_ACTIVATE_FAILED");
      return { done: true };
    }
    const file = await db.storage
      .from("reference")
      .download(`${run.staged_path}/${run.processed_rows}.json`);
    if (file.error || !file.data) throw new Error("ICD10_PART_MISSING");
    const rows = JSON.parse(await file.data.text()) as ReturnType<typeof parseIcd10Order>;
    if (
      !Array.isArray(rows) ||
      rows.length !== Math.min(5000, run.expected_rows - run.processed_rows)
    )
      throw new Error("ICD10_PART_INCOMPLETE");
    for (let offset = 0; offset < rows.length; offset += 500) {
      const write = await db.from("ref_icd10_release_codes").upsert(
        rows.slice(offset, offset + 500).map((row) => ({ ...row, release_id: run.id })),
        { onConflict: "release_id,code" },
      );
      if (write.error) throw new Error("ICD10_STAGE_FAILED");
    }
    const progress = await db.rpc("icd10_release_progress", {
      p_release: run.id,
      p_offset: run.processed_rows + rows.length,
    });
    if (progress.error) throw new Error("ICD10_PROGRESS_FAILED");
    return { done: false };
  } catch (error) {
    await db.rpc("icd10_release_fail", { p_release: run.id });
    throw error;
  }
}
