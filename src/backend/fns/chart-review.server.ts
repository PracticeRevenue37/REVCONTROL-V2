// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { activePrompt } from "./_shared/ai-models";
import { decryptWithKey } from "./_shared/phi-keys.server";
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
import { guardDisclosure } from "./_shared/disclosure.server";
import { verifiedSpans } from "@/lib/qa-quality";
import { sendAlert } from "./_shared/alerts.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: chart-review                     (PRD 9.3-9.6, 15 review-encounter)
// The AI proposes; a certified coder decides.
//
//   { action: "review", run_id, retry_failed? }  one Claude call per sampled encounter
//        (temperature 0, JSON only, schema-validated, retried once; failures go to the
//        coder queue as "AI unavailable"). Concurrency 5. Runs in the background.
//   { action: "get_note", encounter_id }         full note text for the coder QA screen
//        (assigned coder / admin only; every view is written to audit_log)
//
// Only the DE-IDENTIFIED note text is sent to Claude, with billed codes, DOS, POS, specialty,
// patient status and payer type (PRD 9.3). Evidence quotes are checked against the note in code.
// Secrets: ANTHROPIC_API_KEY (without it every encounter goes to manual coder review),
//          PHI_KEY. Execution model lives in _shared/ai-models.ts.
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const VARIANCES = new Set(["match", "overcode", "undercode", "unsupported", "missing_code"]);

// ---------- crypto ----------
const decryptPhi = (v: string | null, keyId?: string | null) => decryptWithKey(v, keyId);

// ---------- schema validation (PRD 9.5) ----------
export function validateReview(j: any): string[] {
  const errs: string[] = [];
  const conf = (v: unknown, where: string) => {
    if (typeof v !== "number" || v < 0 || v > 1) errs.push(`${where}.confidence`);
  };
  if (!j || typeof j !== "object") return ["not an object"];
  if (j.em_review !== null && j.em_review !== undefined) {
    const e = j.em_review;
    if (typeof e !== "object") errs.push("em_review");
    else {
      if (!VARIANCES.has(e.variance)) errs.push("em_review.variance");
      if (
        e.variance !== "match" &&
        e.variance !== "unsupported" &&
        typeof e.supported_code !== "string"
      )
        errs.push("em_review.supported_code");
      conf(e.confidence, "em_review");
    }
  }
  for (const [k, list] of [
    ["procedure_review", j.procedure_review],
    ["diagnosis_review", j.diagnosis_review],
    ["modifier_review", j.modifier_review],
    ["documentation_gaps", j.documentation_gaps],
  ] as const) {
    if (!Array.isArray(list)) errs.push(k);
  }
  (j.procedure_review ?? []).forEach((p: any, i: number) => {
    if (!VARIANCES.has(p?.variance)) errs.push(`procedure_review[${i}].variance`);
    if (typeof p?.billed_cpt !== "string" && p?.variance !== "missing_code")
      errs.push(`procedure_review[${i}].billed_cpt`);
    conf(p?.confidence, `procedure_review[${i}]`);
  });
  (j.modifier_review ?? []).forEach((m: any, i: number) => {
    if (typeof m?.supported !== "boolean") errs.push(`modifier_review[${i}].supported`);
    conf(m?.confidence, `modifier_review[${i}]`);
  });
  (j.diagnosis_review ?? []).forEach((d: any, i: number) => {
    if (typeof d?.billed_icd10 !== "string") errs.push(`diagnosis_review[${i}].billed_icd10`);
  });
  if (typeof j.needs_human_attention !== "boolean") errs.push("needs_human_attention");
  return errs;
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
export function evidenceFound(evidence: string | null | undefined, note: string): boolean {
  if (!evidence) return true;
  const e = normText(evidence)
      .replace(/\.\.\.|…/g, " ")
      .trim(),
    n = normText(note);
  if (!e || n.includes(e)) return true;
  const ew = e.split(" "),
    nw = n.split(" ");
  if (ew.length > 80)
    return ew.slice(0, 40).join(" ").length > 0 && n.includes(ew.slice(0, 12).join(" "));
  let best = 0;
  for (let i = 0; i + Math.max(1, ew.length - 2) <= nw.length; i++) {
    for (const len of [ew.length - 1, ew.length, ew.length + 1]) {
      if (len < 1 || i + len > nw.length) continue;
      const w = nw.slice(i, i + len).join(" ");
      best = Math.max(best, 1 - levenshtein(e, w) / Math.max(e.length, w.length));
      if (best >= 0.9) return true;
    }
  }
  return best >= 0.9;
}

function evidenceChecks(r: any, note: string) {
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

async function unknownCodes(db: SupabaseClient, r: any): Promise<string[]> {
  const out: string[] = [];
  const cpts = [
    r.em_review?.supported_code,
    ...(r.procedure_review ?? []).map((p: any) => p.supported_cpt),
  ].filter(Boolean) as string[];
  for (const c of cpts) if (!/^[0-9]{4}[0-9A-Z]$|^[A-Z][0-9]{4}$/.test(c)) out.push(c);
  const icds = (r.diagnosis_review ?? [])
    .map((d: any) => d.suggested_icd10)
    .filter(Boolean)
    .map((c: string) => c.replace(/\./g, "").toUpperCase());
  const { count } = await db.from("ref_icd10").select("code", { count: "exact", head: true });
  if ((count ?? 0) >= 10000 && icds.length) {
    const { data } = await db.from("ref_icd10").select("code").in("code", icds);
    const ok = new Set((data ?? []).map((x: { code: string }) => x.code));
    icds.filter((c: string) => !ok.has(c)).forEach((c: string) => out.push(c));
  }
  return out;
}

// ---------- Claude call ----------
async function callClaude(system: string, user: string, model: string, apiKey: string) {
  await guardDisclosure(`${system}\n${user}`, "ai");
  const t0 = Date.now();
  const body: Record<string, unknown> = {
    model,
    max_tokens: 3000,
    temperature: 0,
    system,
    messages: [{ role: "user", content: user }],
  };
  let res = await fetch(
    `${Deno.env.get("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com"}/v1/messages`,
    {
      method: "POST",
      signal: AbortSignal.timeout(120000),
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (res.status === 400) {
    delete body.temperature;
    res = await fetch(
      `${Deno.env.get("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com"}/v1/messages`,
      {
        method: "POST",
        signal: AbortSignal.timeout(120000),
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
  }
  const { recordOp } = await import("./_shared/ops-events.server");
  await recordOp("ai_chart_review", res.ok, res.ok ? undefined : `HTTP_${res.status}`);
  if (res.status === 429 || res.status >= 500) {
    await new Promise((r) => setTimeout(r, 5000));
    throw new Error(`Claude API ${res.status}`);
  }
  if (!res.ok) throw new Error(`Claude API ${res.status}`);
  const data = await res.json();
  const text = (data.content ?? [])
    .filter((c: { type: string }) => c.type === "text")
    .map((c: { text: string }) => c.text)
    .join("");
  return { text, usage: data.usage ?? {}, latency: Date.now() - t0 };
}

export function buildUserMessage(ctx: any, note: string) {
  return [
    `Encounter facts: ${JSON.stringify(ctx.facts)}`,
    `Billed lines: ${JSON.stringify(ctx.billed_lines)}`,
    `Applicable NCCI edits for these codes: ${JSON.stringify(ctx.ncci_edits ?? [])}`,
    `encounter_id: ${ctx.encounter_id}`,
    "Chart note:",
    "<<<",
    note,
    ">>>",
  ].join("\n");
}

async function reviewEncounter(
  db: SupabaseClient,
  encounterId: string,
  prompt: { id: string; body: string; model: string } | null,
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
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const model = prompt?.model;
  const { data: noteRow } = await db
    .from("chart_notes")
    .select("deidentified_enc,phi_key_id")
    .eq("sample_encounter_id", encounterId)
    .single();
  const note = await decryptPhi(noteRow?.deidentified_enc ?? null, noteRow?.phi_key_id);
  const { data: ctx } = await db.rpc("review_context", { p_encounter: encounterId });
  let result: any = null,
    valid = false,
    usage: any = {},
    latency = 0,
    lastError = "";
  if (apiKey && prompt && model && note) {
    for (let attempt = 0; attempt < 2 && !valid; attempt++) {
      // invalid output retried once (PRD 9.3)
      try {
        const r = await callClaude(prompt.body, buildUserMessage(ctx, note), model, apiKey);
        usage = {
          input: (usage.input ?? 0) + (r.usage.input_tokens ?? 0),
          output: (usage.output ?? 0) + (r.usage.output_tokens ?? 0),
        };
        latency += r.latency;
        result = JSON.parse(r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1));
        const errs = validateReview(result);
        valid = errs.length === 0;
        if (!valid) lastError = `schema: ${errs.slice(0, 5).join(", ")}`;
      } catch (e) {
        lastError = e instanceof Error ? e.message : "error";
      }
    }
  } else lastError = apiKey ? "no note text" : "ANTHROPIC_API_KEY not set";

  if (valid) {
    // any confidence below the threshold = needs human attention (PRD 9.5)
    const { data: s } = await db
      .from("engine_settings")
      .select("value")
      .eq("key", "tier2.min_confidence")
      .maybeSingle();
    const min = Number(s?.value ?? 0.7);
    const confs = [
      result.em_review?.confidence,
      ...(result.procedure_review ?? []).map((p: any) => p.confidence),
      ...(result.modifier_review ?? []).map((m: any) => m.confidence),
    ].filter((c) => typeof c === "number");
    if (confs.some((c) => c < min)) result.needs_human_attention = true;
    result._checks = {
      evidence_missing: evidenceChecks(result, note),
      unknown_codes: await unknownCodes(db, result),
    };
    if (result._checks.evidence_missing.length) result.needs_human_attention = true;
  }
  const ins = await db
    .from("ai_reviews")
    .insert({
      sample_encounter_id: encounterId,
      org_id: enc.org_id,
      prompt_version_id: prompt?.id ?? null,
      model,
      result: valid ? result : { error: lastError },
      valid,
      input_tokens: usage.input ?? null,
      output_tokens: usage.output ?? null,
      latency_ms: latency || null,
    })
    .select("id")
    .single();
  await db.rpc("create_chart_findings", {
    p_encounter: encounterId,
    p_review: ins.data?.id ?? null,
  });
}

/** Background worker step: reviews visits one at a time (oldest request first) for up to ~40 s. */
export async function reviewTick(db: SupabaseClient, budgetMs = 40_000, preflight = aiPreflight) {
  const end = Date.now() + budgetMs;
  let { data: id } = await db.rpc("claim_next_chart_visit");
  if (!id) {
    await db.rpc("finish_chart_review_runs");
    return { reviewed: 0 };
  }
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
  const prompt = await activePrompt(db, "chart_review");
  const pf = await preflight(fetch, prompt?.model ?? null);
  await db
    .from("audit_log")
    .insert({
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
        `tier2_review_paused:${Date.now()}`,
      );
    return { reviewed: 0, paused: pf.code };
  }
  let reviewed = 0;
  while (id) {
    try {
      await reviewEncounter(db, id as string, prompt ?? null);
    } catch {
      console.error("CHART_REVIEW_FAILED");
      await db.rpc("create_chart_findings", { p_encounter: id, p_review: null });
    }
    reviewed++;
    if (Date.now() >= end) break;
    ({ data: id } = await db.rpc("claim_next_chart_visit"));
  }
  await db.rpc("finish_chart_review_runs");
  return { reviewed };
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
      `${Deno.env.get("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com"}/v1/messages`,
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
  let body: any;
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
    const logged = await db
      .from("audit_log")
      .insert({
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
    const prompt = await activePrompt(db, "chart_review");
    const pf = await aiPreflight(fetch, prompt?.model ?? null);
    // fixed code only; preflight failures use their own action so they don't trip the 1-hour rule
    await db
      .from("audit_log")
      .insert({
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
