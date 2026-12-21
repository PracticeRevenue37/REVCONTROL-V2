// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { activePrompt } from "./_shared/ai-models";
import { decryptWithKey } from "./_shared/phi-keys.server";
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
import { guardDisclosure } from "./_shared/disclosure.server";
import { verifiedSpans } from "@/lib/qa-quality";
import { sendAlert } from "./_shared/alerts.server";
import { claudeFetch } from "./_shared/claude-retry.server";
import { anthropicMessagesUrl } from "./_shared/anthropic-url.server";
import { patientStatus } from "@/lib/patient-status";
import { providerSignatureFound } from "@/lib/chart-signature";
import {
  aiFailureCode,
  chartOutputSchema,
  chartToolRequest,
  chartToolText,
  chartOutputWithRepair,
  untrustedAiData,
  narrativeToolRequest,
  narrativeToolResult,
} from "@/lib/ai-output";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: chart-review                     (PRD 9.3-9.6, 15 review-encounter)
// The AI proposes; a certified coder decides.
//
//   { action: "review", run_id, retry_failed? }  one Claude call per sampled encounter
//        (temperature 0, JSON only, schema-validated, retried once; failures go to the
//        coder queue as "AI unavailable"). One visit per background step.
//   { action: "get_note", encounter_id }         full note text for the coder QA screen
//        (assigned coder / admin only; every view is written to audit_log)
//
// Only the DE-IDENTIFIED note text is sent to Claude, with billed codes, DOS, POS, specialty,
// patient status and payer type (PRD 9.3). Evidence quotes are checked against the note in code.
// Secrets: ANTHROPIC_API_KEY (without it every encounter goes to manual coder review),
//          PHI_KEY. Execution model lives in _shared/ai-models.ts.
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---------- crypto ----------
const decryptPhi = (v: string | null, keyId?: string | null) => decryptWithKey(v, keyId);

// ---------- schema validation (PRD 9.5) ----------
export function validateReview(j: unknown): string[] {
  const checked = chartOutputSchema.safeParse(j);
  return checked.success ? [] : checked.error.issues.map((issue) => issue.path.join("."));
}

// ---------- evidence check (PRD 9.6: fuzzy match 90% or higher) ----------
const normText = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9%./ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
// Each sentence/fragment of a joined quote must match on its own; empty evidence fails.
export function evidenceFound(evidence: string | null | undefined, note: string): boolean {
  const n = normText(note);
  const parts = (evidence ?? "")
    .split(/\.\.\.|…|\n|(?<=[.!?])\s+|"\s*[,;]?\s*"/)
    .map((q) => normText(q).replace(/^[.\s]+|[.\s]+$/g, ""))
    .filter(Boolean);
  return parts.length > 0 && parts.every((e) => quoteFound(e, n));
}
function quoteFound(e: string, n: string): boolean {
  if (n.includes(e)) return true;
  const ew = e.split(" "),
    nw = n.split(" ");
  for (let i = 0; i + Math.max(1, ew.length - 2) <= nw.length; i++) {
    for (const len of [ew.length - 1, ew.length, ew.length + 1]) {
      if (len < 1 || i + len > nw.length) continue;
      const w = nw.slice(i, i + len).join(" ");
      if (1 - levenshtein(e, w) / Math.max(e.length, w.length) >= 0.9) return true;
    }
  }
  return false;
}

type ChartOutput = import("zod").infer<typeof chartOutputSchema>;

function evidenceChecks(r: ChartOutput, note: string) {
  const missing: string[] = [];
  const em = r.em_review;
  if (em && typeof em === "object") {
    const quotes = [em.mdm?.problems?.evidence, em.mdm?.data?.evidence, em.mdm?.risk?.evidence];
    if (quotes.some((q) => !evidenceFound(q, note))) missing.push("em_review");
  }
  for (const p of r.procedure_review ?? [])
    if (!evidenceFound(p.evidence, note)) missing.push(`procedure:${p.billed_cpt}`);
  for (const m of r.modifier_review ?? [])
    if (!evidenceFound(m.evidence, note)) missing.push(`modifier:${m.cpt}`);
  for (const d of r.diagnosis_review ?? [])
    if (!evidenceFound(d.evidence, note)) missing.push(`diagnosis:${d.billed_icd10}`);
  return missing;
}

async function unknownCodes(db: SupabaseClient, r: ChartOutput): Promise<string[]> {
  const out: string[] = [];
  const cpts = [
    r.em_review?.supported_code,
    ...(r.procedure_review ?? []).map((p) => p.supported_cpt),
  ].filter(Boolean) as string[];
  for (const c of cpts) if (!/^[0-9]{4}[0-9A-Z]$|^[A-Z][0-9]{4}$/.test(c)) out.push(c);
  const icds = (
    (r.diagnosis_review ?? []).map((d) => d.suggested_icd10).filter(Boolean) as string[]
  ).map((c: string) => c.replace(/\./g, "").toUpperCase());
  const { count } = await db.from("ref_icd10").select("code", { count: "exact", head: true });
  if ((count ?? 0) >= 10000 && icds.length) {
    const { data } = await db.from("ref_icd10").select("code").in("code", icds);
    const ok = new Set((data ?? []).map((x: { code: string }) => x.code));
    icds.filter((c: string) => !ok.has(c)).forEach((c: string) => out.push(c));
  }
  return out;
}

// ---------- Claude call ----------
async function callClaude(
  system: string,
  user: string,
  model: string,
  apiKey: string,
  signal: AbortSignal,
) {
  await guardDisclosure(`${system}\n${user}`, "ai");
  const t0 = Date.now();
  const body = chartToolRequest(model, system, user);
  const res = await claudeFetch(
    fetch,
    anthropicMessagesUrl(Deno.env.get("ANTHROPIC_BASE_URL")),
    {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
    signal,
    false, // Chart timeouts retry in a later worker tick, not inside this deadline.
  );
  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  const data = await res.json();
  const text = chartToolText(data.content);
  return { text, usage: data.usage ?? {}, latency: Date.now() - t0 };
}

// review_context labels no-E/M claims "established"; the shared rule overrides it with "unknown".
export function withPatientStatus<T extends { facts: unknown; billed_lines: unknown }>(ctx: T): T {
  return {
    ...ctx,
    facts: { ...(ctx.facts as object), patient_status: patientStatus(ctx.billed_lines) },
  };
}

export function buildUserMessage(
  ctx: { facts: unknown; billed_lines: unknown; ncci_edits?: unknown; encounter_id: string },
  note: string,
) {
  return untrustedAiData({
    facts: ctx.facts,
    billed_lines: ctx.billed_lines,
    ncci_edits: ctx.ncci_edits ?? [],
    encounter_id: ctx.encounter_id,
    chart_note: note,
  });
}

export async function reviewEncounter(
  db: SupabaseClient,
  encounterId: string,
  prompt: { id: string; body: string; model: string } | null,
  deadline = Date.now() + 120000,
  aiOn = true,
) {
  const { data: enc } = await db
    .from("sample_encounters")
    .select("id,org_id,note_status")
    .eq("id", encounterId)
    .single();
  if (!enc) return;
  if (enc.note_status === "unavailable") {
    await db.rpc("create_chart_findings", { p_encounter: encounterId, p_review: null });
    return;
  }
  const attempts = await db
    .from("ai_reviews")
    .select("id", { count: "exact", head: true })
    .eq("sample_encounter_id", encounterId)
    .eq("valid", false)
    .contains("result", { error: "TIMEOUT" });
  if (attempts.error || attempts.count === null || attempts.count === undefined)
    throw new Error("REVIEW_HISTORY_FAILED");
  if (aiOn && attempts.count >= 3) {
    const exhausted = await db.rpc("create_chart_findings", {
      p_encounter: encounterId,
      p_review: null,
    });
    if (exhausted.error) throw new Error("REVIEW_FINALIZE_FAILED");
    return;
  }
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const model = prompt?.model;
  const { data: noteRow } = await db
    .from("chart_notes")
    .select("deidentified_enc,phi_key_id")
    .eq("sample_encounter_id", encounterId)
    .single();
  const note = await decryptPhi(noteRow?.deidentified_enc ?? null, noteRow?.phi_key_id);
  // fixed text rule, independent of the AI answer; create_chart_findings reads it from the newest review row
  const signatureMissing = note ? !providerSignatureFound(note) : undefined;
  const { data: ctx } = await db.rpc("review_context", { p_encounter: encounterId });
  let result: unknown = null,
    valid = false,
    usage: { input?: number; output?: number } = {},
    latency = 0,
    lastError = "";
  if (!aiOn) lastError = "AI_DISABLED";
  else if (apiKey && prompt && model && note) {
    const signal = AbortSignal.timeout(chartCallBudget(deadline));
    try {
      result = await chartOutputWithRepair(async (repair) => {
        const user = buildUserMessage(withPatientStatus(ctx), note);
        const r = await callClaude(
          prompt.body,
          repair
            ? `${user}\nThe previous response failed schema validation. Re-evaluate the same data and return a complete schema-valid JSON object with the exact encounter_id.`
            : user,
          model,
          apiKey,
          signal,
        );
        usage = {
          input: (usage.input ?? 0) + (r.usage.input_tokens ?? 0),
          output: (usage.output ?? 0) + (r.usage.output_tokens ?? 0),
        };
        latency += r.latency;
        return r.text;
      }, encounterId);
      valid = true;
    } catch (error) {
      lastError = aiFailureCode(error);
    }
  } else lastError = !apiKey ? "NO_KEY" : !prompt ? "NO_ACTIVE_PROMPT" : "NO_NOTE";

  if (valid) {
    const checked = result as ChartOutput & {
      _checks: { evidence_missing: string[]; unknown_codes: string[]; signature_missing?: boolean };
    };
    // any confidence below the threshold = needs human attention (PRD 9.5)
    const { data: s } = await db
      .from("engine_settings")
      .select("value")
      .eq("key", "tier2.min_confidence")
      .maybeSingle();
    const min = Number(s?.value ?? 0.7);
    const confs = [
      checked.em_review?.confidence,
      ...(checked.procedure_review ?? []).map((p) => p.confidence),
      ...(checked.modifier_review ?? []).map((m) => m.confidence),
    ].filter((c) => typeof c === "number");
    if (confs.some((c) => c < min)) checked.needs_human_attention = true;
    checked._checks = {
      evidence_missing: evidenceChecks(checked, note),
      unknown_codes: await unknownCodes(db, checked),
      signature_missing: signatureMissing,
    };
    if (checked._checks.evidence_missing.length) checked.needs_human_attention = true;
  }
  const ins = await db
    .from("ai_reviews")
    .insert({
      sample_encounter_id: encounterId,
      org_id: enc.org_id,
      prompt_version_id: prompt?.id ?? null,
      model,
      result: valid
        ? result
        : { error: lastError, _checks: { signature_missing: signatureMissing } },
      valid,
      input_tokens: usage.input ?? null,
      output_tokens: usage.output ?? null,
      latency_ms: latency || null,
    })
    .select("id")
    .single();
  if (ins.error || !ins.data?.id) throw new Error("REVIEW_SAVE_FAILED");
  const { recordOp } = await import("./_shared/ops-events.server");
  // switched off by an admin is not an AI outage; don't count it toward the 1-hour failure rule
  if (aiOn) await recordOp("ai_chart_review", valid, valid ? undefined : lastError);
  if (lastError === "TIMEOUT" && (attempts.count ?? 0) + 1 < 3) {
    const released = await db
      .from("sample_encounters")
      .update({ ai_claimed_at: null })
      .eq("id", encounterId);
    if (released.error) throw new Error("REVIEW_RELEASE_FAILED");
    return;
  }
  const finished = await db.rpc("create_chart_findings", {
    p_encounter: encounterId,
    p_review: ins.data?.id ?? null,
  });
  if (finished.error) throw new Error("REVIEW_FINALIZE_FAILED");
}

/** Keep five seconds for result persistence within the worker's deadline. */
export function chartCallBudget(deadline: number) {
  return Math.max(1, Math.min(30_000, deadline - Date.now() - 5_000));
}

/** Background worker step: one visit only, oldest request first, for up to ~40 s. */
export async function reviewTick(db: SupabaseClient, budgetMs = 40_000, preflight = aiPreflight) {
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  console.log(JSON.stringify({ worker: "chart-review", version: "2026-11-13-one-visit-v1", phase: "tick", visit_limit: 1, ai_timeout_ms: 30_000 }));
  const end = Date.now() + budgetMs;
  const { data: id, error: claimError } = await db.rpc("claim_next_chart_visit");
  if (claimError) throw new Error("REVIEW_CLAIM_FAILED");
  if (!id) {
    await db.rpc("finish_chart_review_runs");
    return { reviewed: 0 };
  }
  const aiOn = await chartReviewAiOn(db);
  let prompt: Awaited<ReturnType<typeof activePrompt>> = null;
  if (aiOn) {
    // circuit breaker: back off 1/5/15/60 min while the AI check keeps failing; touch no visit
    const release = () => db.from("sample_encounters").update({ ai_claimed_at: null }).eq("id", id);
    const { data: recent } = await db
      .from("audit_log")
      .select("action,at")
      .like("action", "tier2_tick_preflight_%")
      .order("at", { ascending: false })
      .limit(10);
    const fails = consecutiveFails((recent ?? []) as { action: string }[]);
    if (
      fails &&
      Date.now() <
        new Date((recent as { at: string }[])[0].at).getTime() + backoffMinutes(fails) * 60_000
    ) {
      await release();
      return { reviewed: 0, paused: "BACKOFF" };
    }
    prompt = await activePrompt(db, "chart_review");
    const pf = await preflight(fetch, prompt?.model ?? null);
    await db.from("audit_log").insert({
      action: pf.ok ? "tier2_tick_preflight_ok" : `tier2_tick_preflight_failed:${pf.code}`,
      entity: "ops",
    });
    if (!pf.ok) {
      await release();
      if (fails === 0)
        await sendAlert(
          db,
          "tier2_review_paused",
          `Chart review paused — AI unavailable (${pf.code}). Waiting reviews resume automatically once the AI check passes.`,
          "tier2_review_paused",
        );
      return { reviewed: 0, paused: pf.code };
    }
  }
  try {
    await reviewEncounter(db, id as string, prompt ?? null, end, aiOn);
  } catch {
    await db.from("sample_encounters").update({ ai_claimed_at: null }).eq("id", id);
    throw new Error("CHART_REVIEW_FAILED");
  }
  await db.rpc("finish_chart_review_runs");
  return { reviewed: 1 };
}

/** Admin off switch (feature flag chart_review_ai). No flag row = ON, same as start_chart_review. */
export async function chartReviewAiOn(db: SupabaseClient) {
  const { data } = await db
    .from("feature_flags")
    .select("enabled")
    .eq("flag", "chart_review_ai")
    .maybeSingle();
  return data?.enabled ?? true;
}

/** Minutes to wait after the Nth consecutive failed AI check: 1, 5, 15, then every 60. */
export function backoffMinutes(fails: number) {
  return [1, 5, 15, 60][Math.min(Math.max(fails, 1), 4) - 1];
}
export function consecutiveFails(newestFirst: { action: string }[]) {
  const i = newestFirst.findIndex((r) => r.action === "tier2_tick_preflight_ok");
  return i === -1 ? newestFirst.length : i;
}

// One tiny synthetic call (no patient data) proving key + model work before any visit is touched.
export async function aiPreflight(
  fetchFn: typeof fetch = fetch,
  model: string | null = null,
): Promise<{ ok: boolean; code: string }> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return { ok: false, code: "NO_KEY" };
  if (!model) return { ok: false, code: "NO_ACTIVE_PROMPT" };
  try {
    const res = await fetchFn(
      anthropicMessagesUrl(Deno.env.get("ANTHROPIC_BASE_URL")),
      {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 1,
          messages: [{ role: "user", content: "ping" }],
        }),
      },
    );
    return res.ok ? { ok: true, code: "OK" } : { ok: false, code: `HTTP_${res.status}` };
  } catch (e) {
    return {
      ok: false,
      code: e instanceof Error && /timeout|abort/i.test(e.name + e.message) ? "TIMEOUT" : "NETWORK",
    };
  }
}

/** Made-up figures only (no patient data); exercises the real summary structured-reply request once. */
export const SUMMARY_PROBE_DATA = {
  synthetic_test: true,
  headline_opportunity: "$1,000",
  denials: { count: 4, amount: "$600" },
  underpayments: { count: 2, amount: "$400" },
};
/** One call, no retry, no usage row, nothing written to any report; returns a fixed code only. */
export async function aiSummaryProbe(
  fetchFn: typeof fetch = fetch,
  model: string | null = null,
  system = "Write a two-sentence test summary using only the numbers given.",
): Promise<{ ok: boolean; code: string }> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return { ok: false, code: "NO_KEY" };
  if (!model) return { ok: false, code: "NO_ACTIVE_PROMPT" };
  try {
    const { narrativeInstructions, pinHeadline, checkNumbers } = await import("./run-audit.server");
    const summary = { ...SUMMARY_PROBE_DATA, headline_usd: 1000 };
    const res = await fetchFn(
      anthropicMessagesUrl(Deno.env.get("ANTHROPIC_BASE_URL")),
      {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify(
          narrativeToolRequest(model, narrativeInstructions(system, summary), untrustedAiData(summary)),
        ),
      },
    );
    if (!res.ok) return { ok: false, code: `HTTP_${res.status}` };
    const ai = pinHeadline(narrativeToolResult(await res.json()), 1000);
    if (!ai.pinned || !checkNumbers([...ai.paragraphs, ...ai.next_steps].join(" "), summary).ok)
      return { ok: false, code: "NUMBER_CHECK_FAILED" };
    return { ok: true, code: "OK" };
  } catch (e) {
    const code = aiFailureCode(e);
    return { ok: false, code: code === "DEPENDENCY_UNAVAILABLE" ? "NETWORK" : code };
  }
}

// ---------- HTTP ----------
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!,
    serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let body: { action?: string; encounter_id: string; run_id: string; retry_failed?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const system = token === serviceKey;
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const user = system ? null : (await userDb.auth.getUser(token)).data?.user;
  if (!system && !user) return json({ error: "Not signed in" }, 401);

  if (body.action === "get_note") {
    if (system) return json({ error: "Not available" }, 400);
    const { data: enc } = await db
      .from("sample_encounters")
      .select("org_id")
      .eq("id", body.encounter_id)
      .maybeSingle();
    if (!enc) return json({ error: "Encounter not found" }, 404);
    const { data: ok } = await userDb.rpc("is_member", { target_org: enc.org_id });
    const { data: reviewer } = await userDb.rpc("is_internal_reviewer");
    if (!ok || !reviewer)
      return json({ error: "Only an assigned coder or an admin can read chart notes" }, 403);
    const { data: note } = await db
      .from("chart_notes")
      .select("text_enc,phi_key_id")
      .eq("sample_encounter_id", body.encounter_id)
      .maybeSingle();
    if (!user) return json({ error: "Not signed in" }, 401);
    const logged = await db.from("audit_log").insert({
      actor_id: user.id,
      org_id: enc.org_id,
      action: "view_chart_note",
      entity: "sample_encounters",
      entity_id: body.encounter_id,
    });
    if (logged.error) return json({ error: "Chart note unavailable." }, 503);
    const text = note ? await decryptPhi(note.text_enc, note.phi_key_id) : null;
    const { data: findings, error: findingsError } = await db
      .from("findings")
      .select("id,evidence")
      .eq("sample_encounter_id", body.encounter_id)
      .eq("org_id", enc.org_id);
    if (findingsError) return json({ error: "Chart evidence unavailable." }, 503);
    return json({
      text,
      evidence: Object.fromEntries(
        (findings ?? []).map((f) => [f.id, verifiedSpans(text ?? "", f.evidence?.spans)]),
      ),
    });
  }

  if (body.action === "start") {
    if (system || !user) return json({ error: "Not signed in" }, 401);
    const { data: run } = await db
      .from("audit_runs")
      .select("id,org_id,tier")
      .eq("id", body.run_id)
      .maybeSingle();
    if (!run || run.tier !== 2) return json({ error: "Audit not found" }, 404);
    const { data: owner } = await userDb.rpc("is_org_owner", { target_org: run.org_id });
    const { data: admin } = await userDb.rpc("is_admin");
    if (!owner && !admin) return json({ error: "Audit not found" }, 404);
    if (await chartReviewAiOn(db)) {
      const prompt = await activePrompt(db, "chart_review");
      const pf = await aiPreflight(fetch, prompt?.model ?? null);
      // fixed code only; preflight failures use their own action so they don't trip the 1-hour rule
      await db.from("audit_log").insert({
        actor_id: user.id,
        org_id: run.org_id,
        action: pf.ok ? "tier2_ai_preflight_ok" : `tier2_ai_preflight_failed:${pf.code}`,
        entity: "audit_runs",
        entity_id: run.id,
      });
      if (!pf.ok)
        return json(
          { error: "AI review is unavailable right now — your notes are saved.", code: pf.code },
          503,
        );
    }
    const { error } = await userDb.rpc("start_chart_review", { p_run: run.id });
    if (error) return json({ error: error.message }, 409);
    // queued: the every-minute worker reviews one visit at a time; the button never waits for the review
    return json({ status: "queued" }, 202);
  }

  if (body.action === "tick") {
    if (!system) return json({ error: "Not allowed" }, 403);
    return json(await reviewTick(db));
  }

  if (body.action === "review") {
    const { data: run } = await db
      .from("audit_runs")
      .select("id,org_id,tier,status")
      .eq("id", body.run_id)
      .maybeSingle();
    if (!run || run.tier !== 2) return json({ error: "Audit not found" }, 404);
    if (!system) {
      const { data: owner } = await userDb.rpc("is_org_owner", { target_org: run.org_id });
      const { data: admin } = await userDb.rpc("is_admin");
      if (!owner && !admin) return json({ error: "Not allowed" }, 403);
    }
    if (!["running", "qa_pending"].includes(run.status))
      return json({ error: "Start the chart review first" }, 409);
    if (body.retry_failed) {
      await db
        .from("sample_encounters")
        .update({ review_status: "pending", ai_claimed_at: null })
        .eq("run_id", run.id)
        .eq("review_status", "ai_failed");
      await db
        .from("audit_runs")
        .update({ status: "running" })
        .eq("id", run.id)
        .eq("status", "qa_pending");
    }
    return json({ status: "queued" }, 202);
  }
  return json({ error: "Unknown action" }, 400);
}

if (!Deno.env.get("CHART_REVIEW_TEST")) Deno.serve(handler);
