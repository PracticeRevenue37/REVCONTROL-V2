// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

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
// (matched against the stored daily SAM extract).
//
// Secrets: ANTHROPIC_API_KEY (optional; template summary without it),
// SAM_API_KEY (optional), PECOS_DATASET_ID (optional). Model lives in _shared/ai-models.ts.
// Callers: practice owner of the org, admin, or the service role (scheduled jobs).
// =====================================================================
import { anthropicMessagesUrl } from "./_shared/anthropic-url.server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { codeForSqlState, safeLog, safeBody, SAFE_CODES } from "./_shared/safe-error.server";
import { computeQuickWins, quickWinsPayload } from "@/lib/quick-wins";
import type { Finding, Kpi, Narrative, ReportPayload } from "@/types";

const ENGINE_TIMEOUT_MS = 5 * 60 * 1000;
const NPPES_CACHE_DAYS = 30;
import { activePrompt } from "./_shared/ai-models";
import { BUILD_ID } from "./_shared/build-id.server";
const PECOS_DATASET = Deno.env.get("PECOS_DATASET_ID") ?? "738ed831-af85-4820-b183-45f2e44e6e02";

type Payload = ReportPayload;
type NppesResponse = {
  results?: {
    basic?: {
      status?: string;
      first_name?: string;
      last_name?: string;
      organization_name?: string;
    };
    enumeration_type?: string;
    taxonomies?: { primary: boolean; code?: string; desc?: string; state?: string }[];
    addresses?: { address_purpose: string; state: string }[];
  }[];
};

// ---------------------------------------------------------------------
// 1. Outside lookups (public registry data only, no PHI sent)
// ---------------------------------------------------------------------
async function fetchJson<T>(url: string, ms = 10000): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function refreshNpiLookups(db: SupabaseClient, orgId: string) {
  const { data: org } = await db
    .from("organizations")
    .select("is_test")
    .eq("id", orgId)
    .maybeSingle();
  if ((org as { is_test?: boolean } | null)?.is_test === true) {
    // Test organizations use synthetic check-digit-valid NPIs; skip live CMS NPPES/PECOS calls.
    return;
  }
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
      const j = await fetchJson<NppesResponse>(
        `https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${npi}`,
      );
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
        const p = await fetchJson<unknown>(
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

/** SAM.gov exclusions: matched in the database against the daily stored extract (no SAM API calls per audit). */
export async function samChecks(db: SupabaseClient, runId: string, _orgId: string) {
  const { error } = await db.rpc("screen_sam", { p_run: runId });
  if (error) throw new Error("SAM_SCREEN_FAILED");
}

/** One attempt of one engine (queue worker). Same run_engine SQL as before; 5-minute cap. */
export async function runEngineOnce(
  db: SupabaseClient,
  runId: string,
  engine: string,
  jobRowId?: string,
): Promise<{ status: "done" | "skipped" | "failed"; code?: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Queue jobs run through run_engine_job, which labels the database session so the query can be cancelled.
  const call = jobRowId
    ? db.rpc(
        "run_engine_job" as never,
        { p_run: runId, p_engine: engine, p_row: jobRowId } as never,
      )
    : db.rpc("run_engine", { p_run: runId, p_engine: engine });
  const timeout = new Promise<{ error: { message: string } }>((r) => {
    timer = setTimeout(() => r({ error: { message: "timeout" } }), ENGINE_TIMEOUT_MS);
  });
  const res = (await Promise.race([call, timeout])) as {
    error: { message: string; code?: string } | null;
  };
  if (timer) clearTimeout(timer);
  if (res.error) {
    // 5-minute limit: also stop the database query, not just the wait.
    if (res.error.message === "timeout" && jobRowId)
      await db.rpc("audit_cancel_job" as never, { p_row: jobRowId } as never);
    // Never store/log res.error.message (may contain row values). Fixed code only. 57014 = query cancelled.
    const code =
      res.error.message === "timeout" || res.error.code === "57014"
        ? "ENGINE_TIMEOUT"
        : codeForSqlState(res.error.code);
    await db
      .from("engine_jobs")
      .update({
        status: "failed",
        error: SAFE_CODES[code as keyof typeof SAFE_CODES] ?? code,
        error_code: code,
        finished_at: new Date().toISOString(),
      })
      .eq("run_id", runId)
      .eq("engine", engine);
    safeLog(code as keyof typeof SAFE_CODES, "engine", { run_id: runId, engine });
    return { status: "failed", code };
  }
  const { data: job } = await db
    .from("engine_jobs")
    .select("status,error_code")
    .eq("run_id", runId)
    .eq("engine", engine)
    .single();
  if (!job || job.status === "failed")
    return { status: "failed", code: job?.error_code ?? "ENGINE_FAILED" };
  return { status: job.status === "skipped" ? "skipped" : "done" };
}

// ---------------------------------------------------------------------
// 3. Narrative (PRD 11.1): Claude on aggregates only, every number checked in code
// ---------------------------------------------------------------------
type Summary = Record<string, unknown>;
/**
 * Denial figures for the narrative. Read only from payload fields that exist while the narrative is written.
 * data_reviewed and overview_v1 are added by the reports BEFORE INSERT trigger (test organizations) after
 * narration, so they are normally absent here and denied_claims stays null. denials.by_payer is always present.
 */
export type DenialCounts = { denied_claims: number; fully_denied: number; partially_denied: number };

/** Same rule as report_input_snapshot_0187: a claim is denied when any of its lines has a denial row. */
export function countDenialStatus(claims: { lines: number; denied: number }[]): DenialCounts {
  let denied_claims = 0;
  let fully_denied = 0;
  let partially_denied = 0;
  for (const c of claims) {
    if (c.denied > 0) {
      denied_claims++;
      if (c.denied === c.lines) fully_denied++;
      else if (c.denied < c.lines) partially_denied++;
    }
  }
  return { denied_claims, fully_denied, partially_denied };
}

const PAGE = 1000;
const CHUNK = 200;

async function pagedRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error("DATABASE_OPERATION_FAILED");
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

/**
 * Claim-level denial counts for the run, read before narration (the report snapshot trigger runs after it).
 * Period claims of the run's organization; a line is denied when a denial row exists for it in that organization.
 */
export async function denialClaimCounts(db: SupabaseClient, runId: string): Promise<DenialCounts | null> {
  const { data: run } = await db
    .from("audit_runs")
    .select("org_id,period_start,period_end")
    .eq("id", runId)
    .single();
  if (!run?.period_start || !run?.period_end) return null;
  const orgId = run.org_id as string;
  const claims = await pagedRows<{ id: string }>((from, to) =>
    db
      .from("claims")
      .select("id")
      .eq("org_id", orgId)
      .gte("dos", run.period_start)
      .lte("dos", run.period_end)
      .order("id")
      .range(from, to),
  );
  const claimIds = claims.map((c) => c.id);
  const lines: { id: string; claim_id: string }[] = [];
  for (let i = 0; i < claimIds.length; i += CHUNK) {
    const ids = claimIds.slice(i, i + CHUNK);
    lines.push(
      ...(await pagedRows<{ id: string; claim_id: string }>((from, to) =>
        db.from("claim_lines").select("id,claim_id").in("claim_id", ids).order("id").range(from, to),
      )),
    );
  }
  const denied = new Set<string>();
  const lineIds = lines.map((l) => l.id);
  for (let i = 0; i < lineIds.length; i += CHUNK) {
    const ids = lineIds.slice(i, i + CHUNK);
    const rows = await pagedRows<{ id: string; claim_line_id: string | null }>((from, to) =>
      db
        .from("denials")
        .select("id,claim_line_id")
        .eq("org_id", orgId)
        .in("claim_line_id", ids)
        .order("id")
        .range(from, to),
    );
    for (const d of rows) if (d.claim_line_id) denied.add(d.claim_line_id);
  }
  const perClaim = new Map<string, { lines: number; denied: number }>(
    claimIds.map((id) => [id, { lines: 0, denied: 0 }]),
  );
  for (const l of lines) {
    const c = perClaim.get(l.claim_id);
    if (!c) continue;
    c.lines++;
    if (denied.has(l.id)) c.denied++;
  }
  return countDenialStatus([...perClaim.values()]);
}

/** Written by the server after narration, so the figure never depends on the model. */
export function denialAvailabilitySentence(s: Summary): string {
  const d = (s.denials ?? {}) as Partial<Record<keyof DenialCounts, number | null>>;
  if (typeof d.denied_claims !== "number") return "Claim-level denial counts were not available for this report.";
  if (d.denied_claims === 0) return "No claims in this period were denied.";
  return `${d.denied_claims} claims in this period were denied: ${d.fully_denied ?? 0} fully denied and ${d.partially_denied ?? 0} partially denied.`;
}

export function denialInput(p: Payload, counts?: DenialCounts | null) {
  const rows = (p.denials?.by_payer ?? []).map((r) => ({
    payer: String(r.payer),
    lines: Number(r.lines) || 0,
    denied_lines: Number(r.denied_lines) || 0,
    denied_usd: Math.round((Number(r.denied_usd) || 0) * 100) / 100,
    denial_rate_pct: Number(r.denial_rate_lines_pct) || 0,
  }));
  const denied_usd = rows.reduce((n, r) => n + r.denied_usd, 0);
  return {
    denied_claims: counts?.denied_claims ?? p.data_reviewed?.denied_claims ?? null,
    fully_denied: counts?.fully_denied ?? p.data_reviewed?.fully_denied ?? null,
    partially_denied: counts?.partially_denied ?? p.data_reviewed?.partially_denied ?? null,
    claim_counts_available: counts != null,
    denied_lines: rows.reduce((n, r) => n + r.denied_lines, 0),
    denied_usd: Math.round(denied_usd * 100) / 100,
    by_payer: rows,
  };
}

/** Wording that says the report has no denial data. Checked only when the input shows denials. */
const NO_DENIAL_DATA =
  /\b(?:does not|do not|doesn't|don't)\s+(?:include|contain|show|have|provide|cover)\b[^.]{0,80}\bdenial|\b(?:no|without|lacks?|missing)\b[^.]{0,40}\bdenial[^.]{0,40}\b(?:data|rates?|figures?|information)\b|\bcannot comment\b[^.]{0,120}\bdenial|\bdenial[^.]{0,120}\bcannot comment\b/i;

/** True when the summary shows denied claims, lines or dollars and the text still says the report lacks denial data. */
export function denialStatementOmitted(text: string, s: Summary): boolean {
  const d = (s.denials ?? {}) as { denied_claims?: number | null; denied_lines?: number; denied_usd?: number };
  const denied = (d.denied_claims ?? 0) > 0 || (d.denied_lines ?? 0) > 0 || (d.denied_usd ?? 0) > 0;
  return denied && NO_DENIAL_DATA.test(text);
}

export function summaryFor(p: Payload, counts?: DenialCounts | null): Summary {
  const tier = p.meta?.tier ?? 1;
  const top = (p.findings ?? []).slice(0, 5).map((f) => ({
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
      providers: (p.scorecards ?? []).map((s) => ({
        name: s.name,
        accuracy_pct: s.accuracy_pct,
        band: s.band,
        overcode_pct: s.overcode_pct,
        undercode_pct: s.undercode_pct,
      })),
      top_findings: top,
    };
  }
  const kpi = (k: string) => (p.kpis ?? []).find((x) => x.key === k)?.value ?? null;
  return {
    practice: p.meta?.practice,
    tier: 1,
    period_start: p.meta?.period_start,
    period_end: p.meta?.period_end,
    headline_usd: Number(p.headline?.usd ?? 0),
    buckets: p.headline?.buckets ?? {},
    compliance: p.headline?.compliance ?? {},
    kpis: {
      denial_rates: (p.denials?.by_payer ?? []).map((d) => ({
        payer: d.payer,
        pct: Number(d.denial_rate_lines_pct),
      })),
      days_in_ar: kpi("days_in_ar"),
      net_collection_rate_pct: kpi("net_collection_rate"),
      ar_over_90_pct: kpi("ar_over_90"),
    },
    denials: denialInput(p, counts),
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
      !allowed.some(
        (a) =>
          Math.round(a * f) / f === n ||
          (decimals === 0 && (Math.round(a) === n || Math.trunc(a) === n)),
      )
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
    const t = (s.tier2 ?? {}) as Partial<NonNullable<ReportPayload["tier2"]>>;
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
  const k = (s.kpis ?? {}) as {
    denial_rates?: { payer: string; pct: number }[];
    days_in_ar?: Kpi["value"];
    net_collection_rate_pct?: Kpi["value"];
    ar_over_90_pct?: Kpi["value"];
  };
  const worst = [...(k.denial_rates ?? [])].sort((a, b) => b.pct - a.pct)[0];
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
  const dn = (s.denials ?? {}) as { denied_lines?: number; denied_usd?: number };
  if ((dn.denied_lines ?? 0) > 0)
    kp.push(`${dn.denied_lines} denied lines totaling ${usd(Number(dn.denied_usd ?? 0))} across payers`);
  const p3 =
    high + med > 0
      ? `We also flagged ${high} high and ${med} medium compliance items. These are screening results, not a finding of overpayment, and are shown separately from the revenue amount.`
      : "No compliance items were flagged in this screening.";
  return {
    paragraphs: [
      p1,
      kp.length ? `On revenue cycle health, ${kp.join(", ")}.` : "",
      p3,
      denialAvailabilitySentence(s),
    ].filter(Boolean),
    next_steps: steps,
  };
}

const FALLBACK_PROMPT = `You write the executive summary of a medical billing audit report for a practice manager.
Use ONLY the numbers in the JSON you are given; never calculate or invent numbers. Plain language, each paragraph under 150 words.
Compliance items are screening results, never overpayments. Return JSON only: {"paragraphs": ["..."], "next_steps": ["...", "...", "..."]}`;

async function callClaude(
  system: string,
  summary: Summary,
  apiKey: string,
  model: string,
  signal: AbortSignal,
  db: SupabaseClient,
  promptVersion: number,
  runId?: string,
) {
  const { narrativeToolRequest, narrativeToolResult, untrustedAiData } =
    await import("@/lib/ai-output");
  const { claudeFetch } = await import("./_shared/claude-retry.server");
  const { summaryUsageFetch } = await import("./_shared/summary-usage.server");
  const { guardDisclosure } = await import("./_shared/disclosure.server");
  await guardDisclosure(`${system}\n${JSON.stringify(summary)}`, "ai");
  const body = narrativeToolRequest(model, system, untrustedAiData(summary));
  const res = await claudeFetch(
    summaryUsageFetch(db, fetch, model, promptVersion, runId),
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
  );
  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  return narrativeToolResult(await res.json());
}

// The report shows the headline rounded to whole dollars; the summary must use that exact figure.
const PIN_RULE = (display: string) =>
  `\n\nThe total revenue opportunity shown on the report is exactly ${display}. ` +
  `Your first paragraph must state the total as "${display}" (whole dollars, no cents), and you must never state any other total or sum the areas yourself. ` +
  `Round every dollar amount to the nearest whole dollar (for example $4,492, never $4,491.54). ` +
  `Use only numbers that appear in the data you are given; never add, subtract, combine, or estimate numbers, and never state counts or percentages that are not in the data.`;

export function pinHeadline(ai: { paragraphs: string[]; next_steps: string[] }, headline: number) {
  const display = usd(headline);
  const cents =
    "$" + headline.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fix = (t: string) => t.split(cents).join(display);
  const out = { paragraphs: ai.paragraphs.map(fix), next_steps: ai.next_steps.map(fix) };
  return { ...out, pinned: (out.paragraphs[0] ?? "").includes(display) };
}

/** Shared by live generation and the no-save TEST runner; number rules must not diverge. */
export function narrativeInstructions(system: string, summary: Summary) {
  const allowedList = [...new Set([...collectNumbers(summary), ...SAFE_NUMBERS])]
    .map((n) => Math.round(n * 100) / 100)
    .sort((a, b) => a - b)
    .join(", ");
  return system + PIN_RULE(usd(Number(summary.headline_usd ?? 0))) +
    `\n\nThe only numbers you may write are these (whole-dollar rounding of dollar amounts is fine): ${allowedList}.`;
}

export async function narrate(
  db: SupabaseClient,
  payload: Payload,
  runId?: string,
): Promise<Narrative & { number_check: { ok: boolean; bad?: string[]; error?: string }[] }> {
  const { recordOp } = await import("./_shared/ops-events.server");
  const { aiFailureCode } = await import("@/lib/ai-output");
  const counts = runId
    ? await denialClaimCounts(db, runId).catch(() => {
        safeLog("DATABASE_OPERATION_FAILED", "denial_counts", { run_id: runId });
        return null;
      })
    : null;
  const summary = summaryFor(payload, counts);
  const headline = Number(summary.headline_usd ?? 0);
  summary.headline_display = usd(headline);
  const prompt = await activePrompt(db, "narrative");
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const model = prompt?.model;
  const attempts: { ok: boolean; bad?: string[]; error?: string }[] = [];
  if (apiKey && prompt && model) {
    const signal = AbortSignal.timeout(60000);
    for (let i = 0; i < 2; i++) {
      // first try + one retry
      try {
        const raw = await callClaude(
          narrativeInstructions(prompt?.body ?? FALLBACK_PROMPT, summary),
          summary,
          apiKey,
          model,
          signal,
          db,
          prompt.version,
          runId,
        );
        const ai = pinHeadline(raw, headline);
        const text = [...ai.paragraphs, ...ai.next_steps].join(" ");
        const check = checkNumbers(text, summary);
        const omitted = denialStatementOmitted(text, summary);
        const ok = check.ok && ai.pinned && !omitted;
        const bad = [
          ...(ai.pinned ? check.bad : [...check.bad, "headline_missing"]),
          ...(omitted ? ["denial_data_omitted"] : []),
        ];
        attempts.push({ ok, bad });
        if (ok) {
          await recordOp("ai_narrative", true, undefined, runId, BUILD_ID);
          return {
            build: BUILD_ID,
            paragraphs: runId ? [...ai.paragraphs, denialAvailabilitySentence(summary)] : ai.paragraphs,
            next_steps: ai.next_steps,
            source: "claude",
            model,
            prompt_id: prompt.id,
            prompt_version: prompt?.version ?? null,
            number_check: attempts,
          };
        }
      } catch (e) {
        const code = aiFailureCode(e);
        attempts.push({ ok: false, error: code });
        if (signal.aborted || !(code === "SCHEMA_INVALID" || code.startsWith("SUMMARY_"))) break;
      }
    }
  }
  await recordOp(
    "ai_narrative",
    false,
    attempts.at(-1)?.error ??
      (attempts.length ? "NUMBER_CHECK_FAILED" : !apiKey ? "NO_KEY" : "NO_ACTIVE_PROMPT"),
    runId,
    BUILD_ID,
  );
  return {
    ...templateNarrative(summary),
    build: BUILD_ID,
    source: "template",
    model: model ?? null,
    prompt_id: prompt?.id ?? null,
    prompt_version: prompt?.version ?? null,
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
  options: { notify: boolean } = { notify: true },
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
    return await buildAndSave(db, run, runId, changeNote, actor, undefined, options);
  } catch (e) {
    // Release only the lock (never report data) so a later retry can publish.
    if (tier2Lock) await db.from("report_publish_locks").delete().eq("run_id", runId);
    throw e;
  }
}

/**
 * Quiet republish (admin, audit-action): a new version of the run's published report.
 * No CRM sync, no email, no monitoring tasks. Requires a change note and an existing published version.
 */
export async function republish(
  db: SupabaseClient,
  runId: string,
  changeNote: string | null,
  actor: string | null,
) {
  const note = (changeNote ?? "").trim();
  if (note.length < 3) throw new Error("VALIDATION_FAILED");
  const { data: run } = await db
    .from("audit_runs")
    .select("id,org_id,tier,status")
    .eq("id", runId)
    .single();
  if (!run) throw new Error("NOT_FOUND");
  const { data: current } = await db
    .from("reports")
    .select("id")
    .eq("run_id", runId)
    .is("unpublished_at", null)
    .not("published_at", "is", null)
    .limit(1)
    .maybeSingle();
  if (!current) throw new Error("NOT_FOUND");
  return buildAndSave(db, run, runId, note, actor, undefined, { notify: false });
}

async function buildAndSave(
  db: SupabaseClient,
  run: { org_id: string; tier: number },
  runId: string,
  changeNote: string | null,
  actor: string | null,
  narrative?: Narrative,
  options: { notify: boolean } = { notify: true },
) {
  const built = await db.rpc("build_report_payload", { p_run: runId });
  if (built.error) throw new Error(codeForSqlState(built.error.code));
  const payload = built.data as Payload;
  payload.narrative = narrative ?? (await narrate(db, payload, runId));
  // Append rules-only aggregates after narration so rejection/account data never reaches AI.
  const supplemental = await db.rpc("build_supplemental_audit", { p_run: runId });
  if (supplemental.error && supplemental.error.code !== "PGRST202") throw new Error(codeForSqlState(supplemental.error.code));
  if (supplemental.data) payload.supplemental_audit = supplemental.data;
  // Quick Wins: deterministic top-5 from the same findings; flag-gated, never changes totals.
  const qwFlag = await db.rpc("feature_enabled", { p_flag: "quick_wins", p_org: run.org_id });
  const wins =
    qwFlag.data === true ? computeQuickWins((payload.findings as Finding[] | undefined) ?? []) : [];
  payload.quick_wins = quickWinsPayload(wins);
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
      quick_wins: payload.quick_wins,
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
    const historyFlag = await db.rpc("feature_enabled", {
      p_flag: "report_history",
      p_org: run.org_id,
    });
    const supersede = await db
      .from("reports")
      .update({ unpublished_at: now, ...(historyFlag.data === true ? { superseded_at: now } : {}) })
      .eq("run_id", runId)
      .lt("version", ins.data.version)
      .is("unpublished_at", null)
      .not("published_at", "is", null);
    if (supersede.error) throw new Error(codeForSqlState(supersede.error.code));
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
  if (!hold && options.notify) {
    // Monthly monitoring: Zoho tasks for high alerts are created only once the month's report is published.
    try {
      const { publishMonitoringFollowUps } = await import("./monitoring.server");
      await publishMonitoringFollowUps(db, runId);
    } catch {
      safeLog("DEPENDENCY_UNAVAILABLE", "monitoring_followups");
    }
  }
  // A quiet republish never runs these: they process queues for every organization.
  if (options.notify) await Promise.all([callFunction("crm-sync", {}), callFunction("send-email", {})]);
  return {
    report_id: ins.data.id,
    version: ins.data.version,
    held: !!hold,
    narrative_source: payload.narrative.source,
  };
}

/** Queue step "_narrative": build the payload and write the summary (stored on the job row). */
export async function buildNarrative(db: SupabaseClient, runId: string) {
  const built = await db.rpc("build_report_payload", { p_run: runId });
  if (built.error) throw new Error(codeForSqlState(built.error.code));
  return narrate(db, built.data as Payload, runId);
}

/** Queue step "_publish": idempotent - skips when a newer version already exists. */
export async function publishQueued(
  db: SupabaseClient,
  runId: string,
  baseVersion: number,
  narrative: Narrative | undefined,
) {
  const { data: run } = await db
    .from("audit_runs")
    .select("id,org_id,tier,status")
    .eq("id", runId)
    .single();
  if (!run) throw new Error("NOT_FOUND");
  const { data: latest } = await db
    .from("reports")
    .select("id,version")
    .eq("run_id", runId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest && latest.version > baseVersion)
    return { already_published: true, report_id: latest.id, version: latest.version };
  // A narrative stored by an earlier build is not reused: the summary is written again with this build.
  const current = narrative?.build === BUILD_ID ? narrative : undefined;
  return buildAndSave(db, run, runId, null, null, current);
}

/** Tier 1 start / restart / admin re-run / resume: hand the run to the audit job queue. */
export async function runAudit(db: SupabaseClient, runId: string) {
  const { data: run } = await db
    .from("audit_runs")
    .select("id,org_id,tier,status")
    .eq("id", runId)
    .single();
  if (!run || run.tier !== 1) throw new Error("NOT_FOUND");
  if (!["queued", "running", "failed"].includes(run.status)) return { status: run.status };
  const q = await db.rpc("enqueue_audit_run", { p_run: runId });
  if (q.error) throw new Error(codeForSqlState(q.error.code));
  await db.rpc("audit_wake_worker");
  return { status: "queued", sent: q.data };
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

  // Only these actions exist. An unknown action is refused: it must never start a full audit.
  const action = body.action ?? "run";
  if (!["run", "publish", "republish"].includes(action)) return json(safeBody("VALIDATION_FAILED"), 400);
  const work =
    action === "publish"
      ? publish(db, body.run_id, body.change_note ?? null, actor)
      : action === "republish"
        ? republish(db, body.run_id, body.change_note ?? null, actor)
        : runAudit(db, body.run_id);
  const safe = work.catch(async (e) => {
    const raw = e instanceof Error ? e.message : "";
    const code = raw in SAFE_CODES ? (raw as keyof typeof SAFE_CODES) : "INTERNAL_ERROR"; // never log raw text
    safeLog(code, "run_audit", { run_id: body.run_id });
    if (action !== "republish") await db.from("audit_runs").update({ status: "failed" }).eq("id", body.run_id);
    return safeBody(code);
  });
  const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (rt && action !== "publish" && action !== "republish") {
    rt.waitUntil(safe);
    return json({ status: "started" }, 202);
  }
  return json(await safe);
}

if (!Deno.env.get("RUN_AUDIT_TEST")) Deno.serve(handler);
