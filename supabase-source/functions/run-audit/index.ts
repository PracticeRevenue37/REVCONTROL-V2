// =====================================================================
// Edge Function: run-audit                   (PRD 5 pipeline, 8, 10, 11, 15)
// Runs a queued audit and publishes its report.
//
//   { run_id }                       run every queued engine, score, publish (Tier 1)
//   { run_id, action: "publish",     rebuild the payload + narrative and publish a new
//     change_note? }                 report version (after exclusion review, Tier 2 QA,
//                                    admin correction)
//
// Work runs in the background (EdgeRuntime.waitUntil); the app follows progress in
// engine_jobs / audit_runs. Each engine: own call, 5-minute timeout, 2 retries.
// Before the engines: NPPES + PECOS lookups (public CMS APIs) and SAM.gov exclusions
// (only when SAM_API_KEY is set).
//
// Secrets: ANTHROPIC_API_KEY (optional; template summary without it), ANTHROPIC_MODEL
// (optional override), SAM_API_KEY (optional), PECOS_DATASET_ID (optional).
// Callers: practice owner of the org, admin, or the service role (scheduled jobs).
// =====================================================================
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { codeForSqlState, safeLog, safeBody, SAFE_CODES } from "../_shared/safe-error.ts";

const ENGINE_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const NPPES_CACHE_DAYS = 30;
const DEFAULT_NARRATIVE_MODEL = "claude-haiku-4-5";
const PECOS_DATASET = Deno.env.get("PECOS_DATASET_ID") ?? "738ed831-af85-4820-b183-45f2e44e6e02";

type Payload = Record<string, any>; // report payload (see build_report_payload in migration 0011)

// ---------------------------------------------------------------------
// 1. Outside lookups (public registry data only, no PHI sent)
// ---------------------------------------------------------------------
async function fetchJson(url: string, ms = 10000): Promise<any> {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function refreshNpiLookups(db: SupabaseClient, orgId: string) {
  const { data: provs } = await db
    .from("providers")
    .select("npi")
    .eq("org_id", orgId)
    .not("npi", "is", null);
  const npis = [
    ...new Set(
      (provs ?? [])
        .map((p: { npi: string }) => p.npi.trim())
        .filter((n: string) => /^\d{10}$/.test(n)),
    ),
  ];
  const { data: cached } = await db
    .from("npi_lookups")
    .select("npi,fetched_at,error")
    .in("npi", npis.length ? npis : ["-"]);
  const fresh = new Set(
    (cached ?? [])
      .filter(
        (c: { fetched_at: string; error: string | null }) =>
          !c.error && Date.now() - Date.parse(c.fetched_at) < NPPES_CACHE_DAYS * 864e5,
      )
      .map((c: { npi: string }) => c.npi),
  );
  for (const npi of npis.filter((n) => !fresh.has(n))) {
    const row: Record<string, unknown> = { npi, fetched_at: new Date().toISOString(), error: null };
    try {
      const j = await fetchJson(`https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${npi}`);
      const r = j?.results?.[0];
      row.found = !!r;
      if (r) {
        const b = r.basic ?? {};
        const primary =
          (r.taxonomies ?? []).find((t: { primary: boolean }) => t.primary) ?? r.taxonomies?.[0];
        Object.assign(row, {
          status: b.status ?? null,
          first_name: b.first_name ?? null,
          last_name: b.last_name ?? null,
          name: b.organization_name ?? [b.first_name, b.last_name].filter(Boolean).join(" "),
          enumeration_type: r.enumeration_type ?? null,
          primary_taxonomy_code: primary?.code ?? null,
          primary_taxonomy_desc: primary?.desc ?? null,
          taxonomies: (r.taxonomies ?? []).map((t: Record<string, unknown>) => ({
            code: t.code,
            desc: t.desc,
            primary: t.primary,
            state: t.state,
          })),
          practice_states: [
            ...new Set(
              (r.addresses ?? [])
                .filter((a: { address_purpose: string }) => a.address_purpose === "LOCATION")
                .map((a: { state: string }) => (a.state ?? "").toUpperCase())
                .filter(Boolean),
            ),
          ],
        });
      }
    } catch (e) {
      row.found = false;
      row.error = "DEPENDENCY_UNAVAILABLE";
    }
    if (row.found) {
      try {
        const p = await fetchJson(
          `https://data.cms.gov/data-api/v1/dataset/${PECOS_DATASET}/data?filter[NPI]=${npi}&size=1`,
        );
        row.pecos_enrolled = Array.isArray(p) ? p.length > 0 : null;
      } catch {
        row.pecos_enrolled = null;
      }
    }
    await db.from("npi_lookups").upsert(row, { onConflict: "npi" });
    if (row.error) await db.from("npi_lookups").delete().eq("npi", npi); // do not cache failures as "not found"
  }
}

/** SAM.gov exclusions (live per check). Adds exclusion_checks rows with source SAM. */
async function samChecks(db: SupabaseClient, runId: string, orgId: string) {
  const key = Deno.env.get("SAM_API_KEY");
  if (!key) return;
  await db.from("exclusion_checks").delete().eq("run_id", runId).eq("source", "SAM");
  const { data: provs } = await db
    .from("providers")
    .select("id,full_name,npi")
    .eq("org_id", orgId)
    .neq("active", false);
  const { data: staff } = await db
    .from("staff_roster")
    .select("id,first_name,last_name,npi")
    .eq("org_id", orgId);
  const people = [
    ...(provs ?? []).map((p: any) => ({
      type: "provider",
      id: p.id,
      name: p.full_name as string,
      npi: p.npi as string | null,
    })),
    ...(staff ?? []).map((s: any) => ({
      type: "staff",
      id: s.id,
      name: `${s.first_name} ${s.last_name}`,
      npi: s.npi as string | null,
    })),
  ];
  for (const p of people) {
    const clean = p.name
      .replace(/,.*$/, "")
      .replace(/\b(dr|md|do|np|pa-c|pa|rn)\b\.?/gi, "")
      .trim();
    try {
      const url = `https://api.sam.gov/entity-information/v4/exclusions?api_key=${encodeURIComponent(key)}&exclusionName=${encodeURIComponent(clean)}`;
      const j = await fetchJson(url, 15000);
      const list: any[] = j?.excludedEntity ?? j?.exclusionDetails ?? [];
      const hit =
        list.find(
          (x) =>
            !p.npi || !x?.exclusionIdentification?.npi || x.exclusionIdentification.npi === p.npi,
        ) ?? null;
      const npiMatch = !!(hit && p.npi && hit?.exclusionIdentification?.npi === p.npi);
      await db.from("exclusion_checks").insert({
        run_id: runId,
        org_id: orgId,
        subject_type: p.type,
        subject_id: p.id,
        subject_name: p.name,
        subject_npi: p.npi,
        source: "SAM",
        result: !hit ? "clear" : npiMatch ? "confirmed_match" : "possible_match",
        matched_record: hit
          ? {
              name: [hit.exclusionIdentification?.firstName, hit.exclusionIdentification?.lastName]
                .filter(Boolean)
                .join(" "),
              npi: hit.exclusionIdentification?.npi ?? null,
              exclusion_type: hit.exclusionDetails?.exclusionType ?? null,
              activate_date: hit.exclusionActions?.listOfActions?.[0]?.activateDate ?? null,
            }
          : null,
        data_version: `SAM live ${new Date().toISOString().slice(0, 10)}`,
      });
    } catch (e) {
      safeLog("DEPENDENCY_UNAVAILABLE", "sam_check");
      return; // SAM unavailable: LEIE screening still runs
    }
  }
}

// ---------------------------------------------------------------------
// 2. Engines
// ---------------------------------------------------------------------
async function runEngines(db: SupabaseClient, runId: string): Promise<string[]> {
  const { data: jobs } = await db
    .from("engine_jobs")
    .select("engine,status,attempts")
    .eq("run_id", runId);
  const todo = (jobs ?? [])
    .filter((j: { status: string }) => j.status === "queued" || j.status === "failed")
    .map((j: { engine: string }) => j.engine as string);
  const failed: string[] = [];
  const runOne = async (engine: string) => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const call = db.rpc("run_engine", { p_run: runId, p_engine: engine });
      const timeout = new Promise<{ error: { message: string } }>((r) =>
        setTimeout(() => r({ error: { message: "timeout" } }), ENGINE_TIMEOUT_MS),
      );
      const res = (await Promise.race([call, timeout])) as {
        error: { message: string; code?: string } | null;
      };
      if (res.error) {
        // Never store/log res.error.message (may contain row values). Fixed code only; job stays failed.
        const code = res.error.message === "timeout" ? "TIMEOUT" : codeForSqlState(res.error.code);
        await db
          .from("engine_jobs")
          .update({
            status: "failed",
            error: SAFE_CODES[code],
            error_code: code,
            finished_at: new Date().toISOString(),
          })
          .eq("run_id", runId)
          .eq("engine", engine);
        safeLog(code, "engine", { run_id: runId, engine, attempt });
      }
      const { data: job } = await db
        .from("engine_jobs")
        .select("status")
        .eq("run_id", runId)
        .eq("engine", engine)
        .single();
      if (!res.error && job && job.status !== "failed") return;
      if (attempt === MAX_ATTEMPTS) failed.push(engine);
    }
  };
  // exclusion reads SAM rows written before it; the rest can run in parallel
  const pool = [...todo];
  const workers = Array.from({ length: 3 }, async () => {
    while (pool.length) await runOne(pool.shift()!);
  });
  await Promise.all(workers);
  return failed;
}

// ---------------------------------------------------------------------
// 3. Narrative (PRD 11.1): Claude on aggregates only, every number checked in code
// ---------------------------------------------------------------------
type Summary = Record<string, unknown>;
export function summaryFor(p: Payload): Summary {
  const tier = p.meta?.tier ?? 1;
  const top = (p.findings ?? []).slice(0, 5).map((f: any) => ({
    title: f.title,
    severity: f.severity,
    dollar_impact: Number(f.dollar_impact),
    fix: f.fix,
  }));
  if (tier === 2) {
    return {
      practice: p.meta?.practice,
      tier: 2,
      period_start: p.meta?.period_start,
      period_end: p.meta?.period_end,
      headline_usd: Number(p.headline?.usd ?? 0),
      tier2: p.tier2,
      compliance: p.headline?.compliance ?? {},
      providers: (p.scorecards ?? []).map((s: any) => ({
        name: s.name,
        accuracy_pct: s.accuracy_pct,
        band: s.band,
        overcode_pct: s.overcode_pct,
        undercode_pct: s.undercode_pct,
      })),
      top_findings: top,
    };
  }
  const kpi = (k: string) => (p.kpis ?? []).find((x: any) => x.key === k)?.value ?? null;
  return {
    practice: p.meta?.practice,
    tier: 1,
    period_start: p.meta?.period_start,
    period_end: p.meta?.period_end,
    headline_usd: Number(p.headline?.usd ?? 0),
    buckets: p.headline?.buckets ?? {},
    compliance: p.headline?.compliance ?? {},
    kpis: {
      denial_rates: (p.denials?.by_payer ?? []).map((d: any) => ({
        payer: d.payer,
        pct: Number(d.denial_rate_lines_pct),
      })),
      days_in_ar: kpi("days_in_ar"),
      net_collection_rate_pct: kpi("net_collection_rate"),
      ar_over_90_pct: kpi("ar_over_90"),
    },
    // Same figures as the report page: saved denied claims and the overview's denied claims by payer.
    denials: {
      denied_claims: p.data_reviewed?.denied_claims ?? null,
      by_payer: (p.overview_v1?.by_payer ?? []).map((r: any) => ({
        payer: r.payer_name,
        denied_claims: r.denied_claims,
        denied_lines: r.denied_lines,
        denied_usd: Number(r.denied_usd),
      })),
    },
    workflow_score: p.workflow?.score ?? null,
    top_findings: top,
  };
}

function collectNumbers(v: unknown, out: number[] = []): number[] {
  if (typeof v === "number" && Number.isFinite(v)) out.push(v);
  else if (typeof v === "string")
    for (const m of v.matchAll(/\d[\d,]*(?:\.\d+)?/g)) out.push(Number(m[0].replace(/,/g, "")));
  else if (Array.isArray(v)) v.forEach((x) => collectNumbers(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => collectNumbers(x, out));
  return out;
}
const SAFE_NUMBERS = [1, 2, 3, 5, 7, 10, 30, 35, 50, 60, 90, 96, 100, 120]; // plain-language words (benchmarks, buckets)

export function checkNumbers(text: string, summary: Summary): { ok: boolean; bad: string[] } {
  const allowed = [...collectNumbers(summary), ...SAFE_NUMBERS];
  const bad: string[] = [];
  for (const m of text.matchAll(/\$?\d[\d,]*(?:\.\d+)?%?/g)) {
    const raw = m[0],
      n = Number(raw.replace(/[$,%]/g, ""));
    const decimals = (raw.replace(/[$,%]/g, "").split(".")[1] ?? "").length,
      f = 10 ** decimals;
    if (
      !allowed.some((a) => Math.round(a * f) / f === n || (decimals === 0 && Math.round(a) === n))
    )
      bad.push(raw);
  }
  return { ok: bad.length === 0, bad };
}

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const BUCKET_LABEL: Record<string, string> = {
  recoverable_denials_usd: "denials you can still appeal",
  preventable_future_denials_usd: "preventable future denials",
  underpayments_usd: "payer underpayments",
  aged_ar_at_risk_usd: "old A/R at risk",
  em_undercoding_usd: "possible E/M undercoding",
  bundling_denials_avoidable_usd: "avoidable bundling denials",
};

export function templateNarrative(s: Summary): { paragraphs: string[]; next_steps: string[] } {
  const comp = (s.compliance ?? {}) as Record<string, number>;
  const high = Number(comp.high ?? 0) + Number(comp.critical ?? 0),
    med = Number(comp.medium ?? 0);
  const steps = [
    ...new Set(
      ((s.top_findings ?? []) as { fix: string | null }[])
        .map((f) => f.fix)
        .filter((x): x is string => !!x),
    ),
  ].slice(0, 3);
  if (s.tier === 2) {
    const t = (s.tier2 ?? {}) as Record<string, any>;
    const provs = (s.providers ?? []) as { name: string; accuracy_pct: number; band: string }[];
    return {
      paragraphs: [
        `We reviewed ${t.encounters_sampled ?? 0} sampled encounters for ${s.practice}. Overall coding accuracy was ${t.accuracy_pct ?? 0}%.`,
        provs.length
          ? `By provider: ${provs.map((p) => `${p.name} ${p.accuracy_pct}% (${p.band})`).join("; ")}.`
          : "",
        `Projected annual missed revenue from undercoding is ${usd(Number(s.headline_usd ?? 0))}. This is illustrative, not a statistically valid extrapolation. ` +
          (high + med > 0
            ? `We also found ${high} high and ${med} medium documentation risk items; these are screening results, not an overpayment determination.`
            : ""),
      ].filter(Boolean),
      next_steps: steps,
    };
  }
  const buckets = (s.buckets ?? {}) as Record<string, number>;
  const top = Object.entries(buckets)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const k = (s.kpis ?? {}) as Record<string, any>;
  const worst = [...(k.denial_rates ?? [])].sort((a: any, b: any) => b.pct - a.pct)[0];
  const p1 =
    `We found an estimated ${usd(Number(s.headline_usd ?? 0))} in annual revenue opportunity for ${s.practice}. ` +
    (top.length
      ? `The largest areas are ${top.map(([key, v]) => `${BUCKET_LABEL[key] ?? key} (${usd(v)})`).join(", ")}. `
      : "") +
    "All amounts are estimates based on the data you provided.";
  const kp: string[] = [];
  if (worst) kp.push(`${worst.payer} has the highest denial rate at ${worst.pct}%`);
  if (k.days_in_ar !== null && k.days_in_ar !== undefined)
    kp.push(`days in A/R is ${k.days_in_ar}`);
  if (k.net_collection_rate_pct !== null && k.net_collection_rate_pct !== undefined)
    kp.push(`the net collection rate is ${k.net_collection_rate_pct}%`);
  if (k.ar_over_90_pct !== null && k.ar_over_90_pct !== undefined)
    kp.push(`${k.ar_over_90_pct}% of A/R is over 90 days old`);
  const p3 =
    high + med > 0
      ? `We also flagged ${high} high and ${med} medium compliance items. These are screening results, not a finding of overpayment, and are shown separately from the revenue amount.`
      : "No compliance items were flagged in this screening.";
  return {
    paragraphs: [p1, kp.length ? `On revenue cycle health, ${kp.join(", ")}.` : "", p3].filter(
      Boolean,
    ),
    next_steps: steps,
  };
}

const FALLBACK_PROMPT = `You write the executive summary of a medical billing audit report for a practice manager.
Use ONLY the numbers in the JSON you are given; never calculate or invent numbers. Plain language, each paragraph under 150 words.
Compliance items are screening results, never overpayments. Return JSON only: {"paragraphs": ["..."], "next_steps": ["...", "...", "..."]}`;

async function callClaude(system: string, summary: Summary, apiKey: string, model: string) {
  const body = {
    model,
    max_tokens: 900,
    temperature: 0,
    system,
    messages: [{ role: "user", content: `Audit summary data:\n${JSON.stringify(summary)}` }],
  };
  let res = await fetch(
    `${Deno.env.get("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com"}/v1/messages`,
    {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (res.status === 400) {
    // some models reject temperature
    const { temperature: _t, ...rest } = body;
    res = await fetch(
      `${Deno.env.get("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com"}/v1/messages`,
      {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify(rest),
      },
    );
  }
  if (!res.ok) throw new Error(`Claude API ${res.status}`);
  const data = await res.json();
  const text = (data.content ?? [])
    .filter((c: { type: string }) => c.type === "text")
    .map((c: { text: string }) => c.text)
    .join("");
  const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  if (!Array.isArray(j.paragraphs) || !Array.isArray(j.next_steps))
    throw new Error("Invalid JSON shape");
  return { paragraphs: j.paragraphs.map(String), next_steps: j.next_steps.map(String).slice(0, 3) };
}

async function narrate(db: SupabaseClient, payload: Payload) {
  const summary = summaryFor(payload);
  const { data: prompt } = await db
    .from("prompt_versions")
    .select("id,version,body,model")
    .eq("task", "narrative")
    .eq("is_active", true)
    .maybeSingle();
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const model = Deno.env.get("ANTHROPIC_MODEL") || prompt?.model || DEFAULT_NARRATIVE_MODEL;
  const attempts: { ok: boolean; bad?: string[]; error?: string }[] = [];
  if (apiKey) {
    for (let i = 0; i < 2; i++) {
      // first try + one retry
      try {
        const ai = await callClaude(prompt?.body ?? FALLBACK_PROMPT, summary, apiKey, model);
        const check = checkNumbers([...ai.paragraphs, ...ai.next_steps].join(" "), summary);
        attempts.push({ ok: check.ok, bad: check.bad });
        if (check.ok)
          return {
            ...ai,
            source: "claude",
            model,
            prompt_version: prompt?.version ?? null,
            number_check: attempts,
          };
      } catch (e) {
        attempts.push({ ok: false, error: "DEPENDENCY_UNAVAILABLE" });
      }
    }
  }
  return {
    ...templateNarrative(summary),
    source: "template",
    model: null,
    prompt_version: null,
    number_check: attempts,
  };
}

// ---------------------------------------------------------------------
// 4. Publish (PRD 11.5): versioned, held while exclusion matches wait for review
// ---------------------------------------------------------------------
async function callFunction(name: string, body: unknown) {
  try {
    await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/${name}`, {
      method: "POST",
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch {
    safeLog("DEPENDENCY_UNAVAILABLE", `call_${name.replace(/-/g, "_")}`);
  }
}

export async function publish(
  db: SupabaseClient,
  runId: string,
  changeNote: string | null,
  actor: string | null,
) {
  const { data: run } = await db
    .from("audit_runs")
    .select("id,org_id,tier,status")
    .eq("id", runId)
    .single();
  if (!run) throw new Error("NOT_FOUND");
  // Tier 2 first publish after QA scoring: idempotency lock (migration 0018).
  // Two simultaneous requests -> only one inserts the lock row and builds a version.
  let tier2Lock = false;
  if (run.tier === 2 && run.status === "scoring" && !changeNote) {
    const lock = await db.from("report_publish_locks").insert({ run_id: runId, claimed_by: actor });
    if (lock.error) {
      if (lock.error.code !== "23505") throw new Error(codeForSqlState(lock.error.code));
      const { data: latest } = await db
        .from("reports")
        .select("id,version")
        .eq("run_id", runId)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      return {
        already_published: true,
        report_id: latest?.id ?? null,
        version: latest?.version ?? null,
      };
    }
    tier2Lock = true;
  }
  try {
    return await buildAndSave(db, run, runId, changeNote, actor);
  } catch (e) {
    // Release only the lock (never report data) so a later retry can publish.
    if (tier2Lock) await db.from("report_publish_locks").delete().eq("run_id", runId);
    throw e;
  }
}

/** Quiet republish of one run: a new version of its existing published report. No CRM sync, no email. */
export async function republish(db: SupabaseClient, runId: string, changeNote: string | null, actor: string | null) {
  if (!changeNote || changeNote.trim().length < 3) throw new Error("VALIDATION_FAILED");
  const { data: run } = await db.from("audit_runs").select("id,org_id,tier,status").eq("id", runId).single();
  if (!run) throw new Error("NOT_FOUND");
  const { data: current } = await db
    .from("reports")
    .select("id")
    .eq("run_id", runId)
    .not("published_at", "is", null)
    .is("unpublished_at", null)
    .limit(1);
  if (!current?.length) throw new Error("NOT_FOUND");
  return await buildAndSave(db, run, runId, changeNote.trim(), actor, { notify: false });
}

async function buildAndSave(
  db: SupabaseClient,
  run: { org_id: string; tier: number },
  runId: string,
  changeNote: string | null,
  actor: string | null,
  options: { notify: boolean } = { notify: true },
) {
  const built = await db.rpc("build_report_payload", { p_run: runId });
  if (built.error) throw new Error(codeForSqlState(built.error.code));
  const payload = built.data as Payload;
  payload.narrative = await narrate(db, payload);
  const { data: hold } = await db.rpc("run_hold_reason", { p_run: runId });
  const { data: prev } = await db
    .from("reports")
    .select("version")
    .eq("run_id", runId)
    .order("version", { ascending: false })
    .limit(1);
  const now = new Date().toISOString();
  const ins = await db
    .from("reports")
    .insert({
      run_id: runId,
      org_id: run.org_id,
      version: (prev?.[0]?.version ?? 0) + 1,
      payload,
      published_at: hold ? null : now,
      hold_reason: hold ?? null,
      change_note: changeNote,
      published_by: actor,
    })
    .select("id,version")
    .single();
  if (ins.error) throw new Error(codeForSqlState(ins.error.code));
  if (!hold) {
    // older published versions stay (versioned) but only the newest is shown
    await db
      .from("reports")
      .update({ unpublished_at: now })
      .eq("run_id", runId)
      .lt("version", ins.data.version)
      .is("unpublished_at", null);
  }
  await db
    .from("audit_runs")
    .update({ status: hold ? "qa_pending" : "complete", finished_at: hold ? null : now })
    .eq("id", runId);
  if (!hold) {
    const next = run.tier === 2 ? "tier2_delivered" : "report_delivered";
    const { data: org } = await db
      .from("organizations")
      .select("lead_status")
      .eq("id", run.org_id)
      .single();
    const order = [
      "signed_up",
      "baa_signed",
      "data_uploaded",
      "report_delivered",
      "call_booked",
      "tier2_requested",
      "tier2_delivered",
    ];
    if (order.indexOf(org?.lead_status ?? "") < order.indexOf(next)) {
      await db.from("organizations").update({ lead_status: next }).eq("id", run.org_id);
    }
  }
  await db.from("audit_log").insert({
    actor_id: actor,
    org_id: run.org_id,
    action: !options.notify ? "republish_report" : hold ? "hold_report" : "publish_report",
    entity: "reports",
    entity_id: ins.data.id,
  });
  // republish is quiet: crm-sync and send-email process queues for every organization, so they never run here.
  if (options.notify) await Promise.all([callFunction("crm-sync", {}), callFunction("send-email", {})]);
  return {
    report_id: ins.data.id,
    version: ins.data.version,
    held: !!hold,
    narrative_source: payload.narrative.source,
  };
}

export async function runAudit(db: SupabaseClient, runId: string) {
  const { data: run } = await db
    .from("audit_runs")
    .select("id,org_id,tier,status")
    .eq("id", runId)
    .single();
  if (!run || run.tier !== 1) throw new Error("NOT_FOUND");
  if (!["queued", "running", "failed"].includes(run.status)) return { status: run.status };
  await db
    .from("audit_runs")
    .update({ status: "running", started_at: new Date().toISOString() })
    .eq("id", runId);
  try {
    await refreshNpiLookups(db, run.org_id);
  } catch {
    safeLog("DEPENDENCY_UNAVAILABLE", "nppes", { run_id: runId });
  }
  try {
    await samChecks(db, runId, run.org_id);
  } catch {
    safeLog("DEPENDENCY_UNAVAILABLE", "sam", { run_id: runId });
  }
  const failed = await runEngines(db, runId);
  if (failed.length) {
    await db.from("audit_runs").update({ status: "failed" }).eq("id", runId);
    await db.from("audit_log").insert({
      org_id: run.org_id,
      action: "run_failed:" + failed.join(","),
      entity: "audit_runs",
      entity_id: runId,
    });
    return { status: "failed", failed };
  }
  await db.from("audit_runs").update({ status: "scoring" }).eq("id", runId);
  const scored = await db.rpc("score_audit", { p_run: runId });
  if (scored.error) {
    await db.from("audit_runs").update({ status: "failed" }).eq("id", runId);
    throw new Error(codeForSqlState(scored.error.code));
  }
  return { status: "published", ...(await publish(db, runId, null, null)) };
}

// ---------------------------------------------------------------------
// 5. HTTP handler
// ---------------------------------------------------------------------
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

// Service-role only. Browsers go through `audit-action`, which checks role/org first.
export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!,
    serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!serviceKey || token !== serviceKey) return json(safeBody("FORBIDDEN"), 403);
  let body: {
    run_id?: string;
    action?: string;
    change_note?: string | null;
    actor_id?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return json(safeBody("VALIDATION_FAILED"), 400);
  }
  if (!body.run_id || !/^[0-9a-f-]{36}$/i.test(body.run_id))
    return json(safeBody("VALIDATION_FAILED"), 400);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const actor = body.actor_id && /^[0-9a-f-]{36}$/i.test(body.actor_id) ? body.actor_id : null;

  const work =
    body.action === "publish"
      ? publish(db, body.run_id, body.change_note ?? null, actor)
      : body.action === "republish"
        ? republish(db, body.run_id, body.change_note ?? null, actor)
        : runAudit(db, body.run_id);
  const safe = work.catch(async (e) => {
    const raw = e instanceof Error ? e.message : "";
    const code = raw in SAFE_CODES ? (raw as keyof typeof SAFE_CODES) : "INTERNAL_ERROR"; // never log raw text
    safeLog(code, "run_audit", { run_id: body.run_id });
    // a failed republish leaves the run's status alone: the run was already published
    if (body.action !== "republish") await db.from("audit_runs").update({ status: "failed" }).eq("id", body.run_id);
    return safeBody(code);
  });
  const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (rt && body.action !== "publish" && body.action !== "republish") {
    rt.waitUntil(safe);
    return json({ status: "started" }, 202);
  }
  return json(await safe);
}

if (!Deno.env.get("RUN_AUDIT_TEST")) Deno.serve(handler);
