// Admin-only PHI re-encryption (key rotation, PRD 13.2).
// POST { action: "status" }            counts of rows per key id (no PHI)
// POST { action: "run", limit?: n }    re-encrypt up to n rows per table still on an old key
// Requires: admin, verified session, fresh step-up. Logs counts only — never plaintext or ciphertext.
import { authenticatedSecurity } from "./_shared/security.server";
import { currentKeyId, decryptWithKey, encryptWithCurrent } from "./_shared/phi-keys.server";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const REKEY_TABLES = {
  claims: ["patient_account_enc", "patient_name_enc"],
  chart_notes: ["text_enc", "deidentified_enc"],
  staff_roster: ["dob_enc"],
  scrub_lines: ["auth_number_enc"],
} as const;
type Table = keyof typeof REKEY_TABLES;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function rekeyTable(db: any, table: Table, limit: number) {
  const cols = REKEY_TABLES[table];
  const { data, error } = await db
    .from(table)
    .select(["id", "phi_key_id", ...cols].join(","))
    .neq("phi_key_id", currentKeyId())
    .limit(limit);
  if (error) return { done: 0, failed: 0, error: "READ_FAILED" };
  let done = 0,
    failed = 0;
  for (const row of (data ?? []) as Record<string, string | null>[]) {
    try {
      const patch: Record<string, string | null> = { phi_key_id: currentKeyId() };
      for (const c of cols)
        patch[c] = row[c]
          ? await encryptWithCurrent(await decryptWithKey(row[c], row.phi_key_id))
          : null;
      // only update if nobody else re-keyed it meanwhile
      const { error: upErr } = await db
        .from(table)
        .update(patch)
        .eq("id", row.id)
        .eq("phi_key_id", row.phi_key_id);
      if (upErr) failed++;
      else done++;
    } catch {
      failed++;
    }
  }
  return { done, failed };
}

export async function handlePhiRekey(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  const { data: isAdmin } = await auth.db.rpc("is_admin");
  if (!isAdmin) return reply({ error: "Not allowed." }, 403);
  const body = (await request.json().catch(() => ({}))) as { action?: string; limit?: number };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabaseAdmin as any;
  if (body.action === "status") {
    const out: Record<string, number> = {};
    for (const t of Object.keys(REKEY_TABLES) as Table[]) {
      const { count } = await db
        .from(t)
        .select("id", { count: "exact", head: true })
        .neq("phi_key_id", currentKeyId());
      out[t] = count ?? 0;
    }
    return reply({ current_key_id: currentKeyId(), pending: out });
  }
  if (body.action !== "run") return reply({ error: "Unknown action." }, 400);
  const { error: stepErr } = await auth.db.rpc("security_require_step_up");
  if (stepErr)
    return reply({ error: "Please verify your identity again.", code: "STEP_UP_REQUIRED" }, 403);
  if (!process.env["PHI_KEY"])
    return reply({ error: "Encryption key is not configured.", code: "PHI_KEY_UNAVAILABLE" }, 503);
  const limit = Math.min(Math.max(Number(body.limit) || 500, 1), 2000);
  const result: Record<string, { done: number; failed: number }> = {};
  for (const t of Object.keys(REKEY_TABLES) as Table[]) result[t] = await rekeyTable(db, t, limit);
  const total = Object.values(result).reduce((s, r) => s + r.done, 0);
  const failed = Object.values(result).reduce((s, r) => s + r.failed, 0);
  await db.from("audit_log").insert({
    actor_id: auth.user.id,
    action: `phi_rekey:${currentKeyId()}:${total}:${failed}`,
    entity: "phi_keys",
  });
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  console.log(JSON.stringify({ fn: "phi-rekey", key_id: currentKeyId(), rows: total, failed }));
  return reply({ current_key_id: currentKeyId(), result });
}

export const getHandler = () => handlePhiRekey;
