// Automatic data feeds (PRD 7.5). Every fetched file is copied into the uploads bucket, registered with the
// same gates as an upload (register_connector_file) and parsed by the unchanged parse-file pipeline.
// Logs carry fixed codes and counts only - never file names, contents or patient data.
import type { SupabaseClient } from "@supabase/supabase-js";
import { authenticatedSecurity, takeRate } from "./_shared/security.server";
import { connectorFor } from "./connectors/sources.server";
import { detectX12, type ConnectionRow } from "./connectors/types";
import { inspectUpload } from "@/lib/file-security";
import { BAA_20261130_VERSION } from "@/data/baa/2026-11-30";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f-]{36}$/i;
const MAX_FILES_PER_RUN = 25;
const COLS = "id,org_id,type,vendor,status,last_sync_at,drop_path,secret_ref,intake_purpose";
const code = (e: unknown) => {
  const m = e instanceof Error ? e.message : "";
  return /^[A-Z_]{3,40}$/.test(m) ? m : "SYNC_FAILED";
};

export async function syncConnection(
  db: SupabaseClient,
  c: ConnectionRow,
  trigger: "schedule" | "manual",
) {
  const run = (
    await db
      .from("sync_runs")
      .insert({ connection_id: c.id, org_id: c.org_id, trigger })
      .select("id")
      .single()
  ).data as { id: string } | null;
  const skipped: Record<string, number> = {};
  const skip = (k: string) => {
    skipped[k] = (skipped[k] ?? 0) + 1;
  };
  let files = 0,
    rows = 0,
    failed = 0,
    status: string = "ok",
    err: string | null = null,
    connStatus = c.status;
  try {
    const { data: baaRow } = await db
      .from("baa_agreements")
      .select("id")
      .eq("org_id", c.org_id)
      .eq("baa_version", BAA_20261130_VERSION)
      .not("signed_at", "is", null)
      .not("signed_ip", "is", null)
      .limit(1)
      .maybeSingle();
    const { data: baaDetail } = baaRow?.id
      ? await db
          .from("baa_acceptance_details")
          .select("agreement_id")
          .eq("agreement_id", baaRow.id)
          .maybeSingle()
      : { data: null };
    if (!baaRow?.id || !baaDetail?.agreement_id) {
      status = "skipped";
      err = "BAA_REQUIRED";
    } else {
    const conn = connectorFor(db, c);
    const t = await conn.test();
    if (!t.ok) {
      status = "skipped";
      err = t.code;
      connStatus = t.status;
    } else {
      connStatus = "active";
      const list = (await conn.listNewFiles(c.last_sync_at)).slice(0, MAX_FILES_PER_RUN * 4);
      const { data: seen } = await db
        .from("connection_files")
        .select("remote_path,remote_version")
        .eq("connection_id", c.id);
      const done = new Set((seen ?? []).map((s) => `${s.remote_path}|${s.remote_version}`));
      const { processFile } = await import("./parse-file.server");
      const fresh = list.filter((x) => !done.has(`${x.path}|${x.version}`));
      if (fresh.length > MAX_FILES_PER_RUN) skipped.OVER_LIMIT = fresh.length - MAX_FILES_PER_RUN;
      for (const f of fresh.slice(0, MAX_FILES_PER_RUN)) {
        try {
          // Automatic pulls count toward the practice's daily file limit.
          const { data: lim } = await db
            .rpc("upload_limits", { p_org: c.org_id })
            .single<{ used_today: number; reserved: number; max_daily_files: number }>();
          if (!lim || lim.used_today + lim.reserved >= lim.max_daily_files) {
            skip("DAILY_LIMIT");
            break;
          }
          const bytes = await conn.fetch(f);
          const kind = c.intake_purpose === "pre_submission" ? inspectUpload(bytes) : null;
          const type =
            c.intake_purpose === "pre_submission"
              ? kind === "837P"
                ? "837P"
                : kind === "CSV"
                  ? "charge_detail"
                  : null
              : detectX12(bytes);
          if (!type) {
            skip("NOT_X12");
            continue;
          }
          const safe = f.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-80);
          const path = `${c.org_id}/connectors/${c.id}/${Date.now()}-${safe}`;
          const up = await db.storage
            .from("uploads")
            .upload(path, bytes, { contentType: "text/plain", upsert: false });
          if (up.error) throw new Error("STORE_FAILED");
          const { data: fileId, error } = await db.rpc(
            c.intake_purpose === "pre_submission"
              ? "register_scrub_connector_file"
              : "register_connector_file",
            {
              p_connection: c.id,
              p_storage_path: path,
              p_original_name: f.name.slice(0, 200),
              p_report_type: type,
              p_size_bytes: bytes.byteLength,
              p_remote_path: f.path,
              p_remote_version: f.version,
            },
          );
          if (error || !fileId) {
            await db.storage.from("uploads").remove([path]);
            if (!error) skip("REJECTED");
            if (error) throw new Error(code(new Error(error.message)));
            continue;
          }
          files++;
          const r = await processFile(db, fileId as string).catch(async () => {
            await db
              .from("files")
              .update({
                status: "failed",
                error: { message: "We couldn't read this file. Please check the export." },
              })
              .eq("id", fileId as string);
            return { status: "failed", rows: 0 };
          });
          rows += r.rows ?? 0;
          if (r.status === "failed") failed++;
        } catch (e) {
          failed++;
          err = code(e);
          if (["UPLOADS_CLOSED", "BAA_REQUIRED", "CONNECTION_NOT_ACTIVE"].includes(err)) break;
        }
      }
      if (failed) status = files ? "partial" : "failed";
    }
    }
  } catch (e) {
    status = "failed";
    err = code(e);
    connStatus = "error";
  }
  const now = new Date().toISOString();
  if (run)
    await db
      .from("sync_runs")
      .update({ finished_at: now, files, rows, status, error_code: err, skipped })
      .eq("id", run.id);
  await db
    .from("connections")
    .update({
      status: connStatus,
      last_error: status === "ok" ? null : err,
      ...(status === "ok" || status === "partial" ? { last_sync_at: now } : {}),
      updated_at: now,
    })
    .eq("id", c.id);
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  console.log(
    JSON.stringify({
      fn: "connectors",
      type: c.type,
      status,
      files,
      rows,
      failed,
      skipped,
      code: err,
    }),
  );
  return { status, files, rows, failed, skipped, code: err };
}

async function handle(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    connection_id?: string;
  } | null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const service =
    !!process.env["SUPABASE_SERVICE_ROLE_KEY"] &&
    token === process.env["SUPABASE_SERVICE_ROLE_KEY"];

  if (body?.action === "nightly") {
    if (!service) return reply({ error: "Not allowed." }, 403);
    const { data } = await db
      .from("connections")
      .select(COLS)
      .in("type", ["sftp", "clearinghouse"])
      .in("status", ["active", "error", "pending_enrollment"]);
    const results = [];
    for (const c of (data ?? []) as ConnectionRow[])
      results.push((await syncConnection(db, c, "schedule")).status);
    return reply({ connections: results.length, results });
  }

  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  if (body?.action === "sync" && body.connection_id && UUID.test(body.connection_id)) {
    // RLS check as the caller: owners see only their own org's connections, admins see all.
    const { data: visible } = await auth.db
      .from("connections")
      .select("id")
      .eq("id", body.connection_id)
      .maybeSingle();
    if (!visible || !["practice_owner", "admin"].includes(auth.ctx.role ?? ""))
      return reply({ error: "Not allowed." }, 403);
    if (!(await takeRate(`connector-sync:${body.connection_id}`, 6, 3600)))
      return reply({ error: "Please wait a few minutes before syncing again." }, 429);
    const { data: c } = await db
      .from("connections")
      .select(COLS)
      .eq("id", body.connection_id)
      .single();
    if (!c || (c as ConnectionRow).status === "disconnected")
      return reply({ error: "This connection is disconnected." }, 409);
    await db.from("audit_log").insert({
      actor_id: auth.user.id,
      org_id: (c as ConnectionRow).org_id,
      action: "connection_sync_now",
      entity: "connections",
      entity_id: body.connection_id,
    });
    return reply(await syncConnection(db, c as ConnectionRow, "manual"));
  }
  return reply({ error: "Invalid request." }, 400);
}

export const getHandler = () => handle;
