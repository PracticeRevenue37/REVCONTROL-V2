import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authenticatedSecurity, takeRate } from "./_shared/security.server";
import { currentKeyId, encryptWithCurrent } from "./_shared/phi-keys.server";
import { inspectUpload } from "@/lib/file-security";
import { draftSchema, draftLineSchema, type DraftInput } from "@/lib/claims/input";
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
async function must<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const r = await p;
  if (r.error) {
    const m = String((r.error as { message?: string }).message ?? "");
    throw new Error(
      /PLAN_LIMIT:/.test(m)
        ? m.replace(/^.*?PLAN_LIMIT:\s*/s, "PLAN_LIMIT:")
        : "SCRUB_REQUEST_FAILED",
    );
  }
  return r.data;
}
export async function parseDrafts(bytes: Uint8Array): Promise<DraftInput[]> {
  const kind = inspectUpload(bytes);
  if (!["837P", "CSV"].includes(kind)) throw new Error("SCRUB_FORMAT_REJECTED");
  const { parse837P, parseCsv, mapColumns, parseDate, splitCodes, parseMoney, tokenizeX12 } =
    await import("./parse-file.server");
  const text = new TextDecoder().decode(bytes);
  if (kind === "837P") {
    const claims = parse837P(text),
      { segments } = tokenizeX12(text);
    let index = -1,
      line = 0;
    const auth = new Map<string, string>();
    for (const s of segments) {
      if (s[0] === "CLM") {
        index++;
        line = 0;
      }
      if (s[0] === "SV1") line++;
      if (s[0] === "REF" && s[1] === "G1" && index >= 0) auth.set(`${index}:${line}`, s[2] ?? "");
    }
    return claims.map((c, i) =>
      draftSchema.parse({
        ...c,
        lines: c.lines.map((l) => ({
          ...l,
          dos: l.dos || c.dos,
          auth_number: auth.get(`${i}:${l.line_no}`) || auth.get(`${i}:0`) || "",
        })),
      }),
    );
  }
  const rows = parseCsv(text),
    m = mapColumns(rows, "charge_detail");
  if (m.missing.length) throw new Error("SCRUB_COLUMNS_REQUIRED");
  const ai = m.headers.findIndex((h) =>
    /^(auth number|authorization number|prior auth)$/i.test(h.trim()),
  );
  const get = (r: string[], k: string) =>
    m.map[k] === undefined ? "" : (r[m.map[k]] ?? "").trim();
  const grouped = new Map<string, DraftInput>();
  for (const row of rows.slice(m.headerIndex + 1)) {
    if (row.every((v) => !v.trim())) continue;
    const dos = parseDate(get(row, "dos")) ?? "",
      claim = get(row, "claim_number"),
      key = `${claim}|${dos}`;
    let c = grouped.get(key);
    if (!c) {
      c = {
        claim_number: claim,
        patient_key: get(row, "patient_account"),
        payer: get(row, "payer"),
        rendering_npi: get(row, "rendering_npi"),
        dos,
        pos: get(row, "pos"),
        lines: [],
      };
      grouped.set(key, c);
    }
    const amount = parseMoney(get(row, "charge"));
    if (amount === null || !Number.isFinite(amount)) throw new Error("SCRUB_INVALID_ROW");
    c.lines.push({
      line_no: Number(get(row, "line_no")),
      cpt: get(row, "cpt").toUpperCase(),
      modifiers: splitCodes(get(row, "modifiers")),
      units: Number(get(row, "units") || 1),
      icd10: splitCodes(get(row, "icd10")).map((s) => s.replace(/\./g, "")),
      dos,
      auth_number: ai >= 0 ? row[ai] : "",
    });
  }
  return [...grouped.values()].map((c) => draftSchema.parse(c));
}
export async function processScrubFile(
  db: SupabaseClient,
  fileId: string,
): Promise<{ status: string; rows: number }> {
  const file = await must(
    db
      .from("files")
      .select("id,org_id,storage_path,intake_purpose,uploaded_by")
      .eq("id", fileId)
      .single(),
  );
  if (!file || file.intake_purpose !== "pre_submission") throw new Error("NOT_ALLOWED");
  await must(
    db
      .from("files")
      .update({ status: "quarantined", validation_status: "quarantined" })
      .eq("id", fileId),
  );
  try {
    const blob = await must(db.storage.from("uploads").download(file.storage_path));
    if (!blob) throw new Error("SCRUB_SOURCE_UNAVAILABLE");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    await must(db.rpc("scrub_bind_payload", { p_file: fileId, p_hash: digest }));
    const drafts = await parseDrafts(bytes);
    if (drafts.length > 500) throw new Error("BATCH_SIZE");
    const { hashPatient } = await import("./parse-file.server");
    const inputs = [];
    for (const c of drafts) {
      const ck = await hashPatient(file.org_id, `scrub:${c.claim_number}|${c.dos}`);
      inputs.push({
        claim_key: ck,
        claim_ref: `•••${ck.slice(-8)}`,
        patient_hash: c.patient_key ? await hashPatient(file.org_id, c.patient_key) : "",
        payer: c.payer,
        rendering_npi: c.rendering_npi,
        dos: c.dos,
        pos: c.pos,
        lines: await Promise.all(
          c.lines.map(async (l) => ({
            ...l,
            auth_number_enc: l.auth_number ? await encryptWithCurrent(l.auth_number) : null,
            phi_key_id: l.auth_number ? currentKeyId() : null,
            auth_number: undefined,
          })),
        ),
      });
    }
    const count = await must(
      db.rpc("scrub_ingest", { p_file: fileId, p_claims: inputs, p_actor: file.uploaded_by }),
    );
    const batch = await must(db.from("scrub_batches").select("id").eq("file_id", fileId).single());
    if (!batch) throw new Error("SCRUB_BATCH_UNAVAILABLE");
    const claims = await must(db.from("scrub_claims").select("id").eq("batch_id", batch.id));
    for (const c of claims ?? []) await must(db.rpc("scrub_evaluate", { p_claim: c.id }));
    await must(
      db
        .from("files")
        .update({ status: "parsed", validation_status: "validated", row_count: count, error: null })
        .eq("id", fileId),
    );
    return { status: "parsed", rows: Number(count) };
  } catch (e) {
    const lim =
      e instanceof Error && e.message.startsWith("PLAN_LIMIT:") ? e.message.slice(11) : null;
    await db
      .from("files")
      .update({
        status: "failed",
        error: {
          message: lim ?? "Claim check failed. Verify CSV columns, dates and format, then retry.",
          ...(lim ? { code: "plan_limit" } : {}),
        },
      })
      .eq("id", fileId);
    throw new Error("SCRUB_PROCESS_FAILED");
  }
}
export async function handleScrubber(request: Request): Promise<Response> {
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  if (!["practice_owner", "practice_member", "coder", "admin"].includes(auth.ctx.role ?? ""))
    return reply({ error: "Not allowed." }, 403);
  const b = z
    .object({
      action: z.enum(["process", "correct", "recheck", "submit", "export"]),
      org_id: z.string().uuid(),
      file_id: z.string().uuid().optional(),
      claim_id: z.string().uuid().optional(),
      revision: z.number().int().positive().optional(),
      pos: z.string().max(2).optional(),
      lines: z.array(draftLineSchema).max(100).optional(),
      ids: z.array(z.string().uuid()).max(500).optional(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!b.success) return reply({ error: "Invalid request." }, 400);
  const v = b.data;
  const allowed = await auth.db.rpc("scrub_can_access", { p_org: v.org_id });
  if (allowed.error || !allowed.data) return reply({ error: "Not allowed." }, 403);
  if (!(await takeRate(`scrub:${auth.user.id}`, 60, 3600)))
    return reply({ error: "Please try again later." }, 429);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  try {
    if (v.action === "process" && v.file_id) {
      const f = await must(
        db
          .from("files")
          .select("id")
          .eq("id", v.file_id)
          .eq("org_id", v.org_id)
          .eq("intake_purpose", "pre_submission")
          .maybeSingle(),
      );
      if (!f) return reply({ error: "Not allowed." }, 403);
      return reply(await processScrubFile(db, v.file_id));
    }
    if (v.action === "export") {
      if ((await auth.db.rpc("security_require_step_up")).error)
        return reply({ error: "Please verify your identity again." }, 403);
      const rows = (await must(
        auth.db.rpc("scrub_worklist", { p_org: v.org_id }),
      )) as unknown as import("@/lib/claims/types").ScrubClaim[];
      const ids = new Set(v.ids ?? []);
      const out = rows
        .filter((r) => ids.has(r.id))
        .flatMap((r) =>
          r.factors
            .filter((f) => f.category !== "history")
            .map((f) => ({
              claim_ref: r.claim_ref,
              payer: r.payer,
              line_no: f.line_no,
              rule: f.key,
              reason: f.title,
              suggested_correction: f.fix,
              risk_score: r.score,
              revision: r.revision,
            })),
        );
      await must(
        db
          .from("audit_log")
          .insert({
            actor_id: auth.user.id,
            org_id: v.org_id,
            action: "export_scrub_corrections",
            entity: "scrub_claims",
          }),
      );
      return reply({ rows: out });
    }
    if (!v.claim_id || !v.revision) return reply({ error: "Invalid request." }, 400);
    const c = await must(
      db
        .from("scrub_claims")
        .select("id")
        .eq("id", v.claim_id)
        .eq("org_id", v.org_id)
        .maybeSingle(),
    );
    if (!c) return reply({ error: "Not allowed." }, 403);
    if (v.action === "correct" && v.lines && v.pos !== undefined) {
      if (!v.lines.length || new Set(v.lines.map((l) => l.line_no)).size !== v.lines.length)
        return reply({ error: "Each existing line must be corrected exactly once." }, 400);
      const lines = await Promise.all(
        v.lines.map(async (l) => ({
          ...l,
          auth_number: undefined,
          auth_action: l.auth_action ?? "keep",
          auth_number_enc:
            l.auth_action === "replace" && l.auth_number
              ? await encryptWithCurrent(l.auth_number)
              : null,
          phi_key_id: currentKeyId(),
        })),
      );
      await must(
        db.rpc("scrub_correct", {
          p_claim: c.id,
          p_revision: v.revision,
          p_lines: lines,
          p_pos: v.pos,
          p_actor: auth.user.id,
        }),
      );
    } else if (v.action === "recheck")
      await must(
        db.rpc("scrub_recheck", { p_claim: c.id, p_revision: v.revision, p_actor: auth.user.id }),
      );
    else if (v.action === "submit")
      await must(
        db.rpc("scrub_submit", { p_claim: c.id, p_revision: v.revision, p_actor: auth.user.id }),
      );
    else return reply({ error: "Invalid request." }, 400);
    return reply({ ok: true });
  } catch {
    return reply(
      {
        error:
          "Could not complete the check. Refresh for the latest revision; unresolved or incomplete claims cannot be submitted.",
      },
      409,
    );
  }
}
export const getHandler = () => handleScrubber;
