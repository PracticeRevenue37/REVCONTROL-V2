import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { AppShell, btn, btnOutline, ErrorMsg } from "@/components/onboarding/ui";
import { useOrgContext } from "@/lib/onboarding";
import { fmtDateTime, money, period } from "@/lib/audit-format";
import { ChecksList, Disclaimer, FindingsTable, Headline, MoneyList, Tile, type Level } from "@/components/audit/report-parts";

const T = "Audit report | RCM Audit Platform";
const D = "Tier 1 Revenue Audit report for your practice.";

export const Route = createFileRoute("/app/audits/$runId/report")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  head: () => ({
    meta: [
      { title: T },
      { name: "description", content: D },
      { property: "og:title", content: T },
      { property: "og:description", content: D },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Report,
});

const MONEY_ROWS: [string, string][] = [
  ["recoverable_denials_usd", "Recoverable denials"],
  ["preventable_future_denials_usd", "Preventable future denials"],
  ["underpayments_usd", "Underpayments"],
  ["aged_ar_at_risk_usd", "Aged A/R at risk"],
  ["em_undercoding_usd", "E/M undercoding"],
  ["bundling_denials_avoidable_usd", "Avoidable bundling denials"],
];
const num = (v: unknown) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));

type Data = { run: any; org: string; jobs: any[]; findings: any[]; report: any };

function Report() {
  const { runId } = Route.useParams();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const ctx = useOrgContext();

  useEffect(() => {
    (async () => {
      const [r, j, f, rep] = await Promise.all([
        supabase.from("audit_runs").select("*").eq("id", runId).maybeSingle(),
        supabase.from("engine_jobs").select("*").eq("run_id", runId),
        supabase.from("findings").select("*").eq("run_id", runId).order("priority_score", { ascending: false }),
        supabase.from("reports").select("*").eq("run_id", runId).order("version", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const e = r.error || j.error || f.error || rep.error;
      if (e) return setErr(e.message);
      if (!r.data) return setErr("We couldn't find this audit.");
      const o = await supabase.from("organizations").select("name").eq("id", r.data.org_id).maybeSingle();
      setD({ run: r.data, org: o.data?.name ?? "", jobs: j.data ?? [], findings: f.data ?? [], report: rep.data ?? null });
    })();
  }, [runId, reload]);

  if (err) return <AppShell><ErrorMsg msg={err} /></AppShell>;
  if (!d) return <AppShell><p className="text-lg text-muted-foreground">Loading report…</p></AppShell>;

  const t = d.run.totals ?? {};
  const ci = t.compliance_items ?? {};
  const job = (name: string) => d.jobs.find((x) => x.engine === name || x.engine_name === name);
  const denials = job("denials")?.metrics ?? {};
  const ar = job("ar")?.metrics ?? {};
  const byPayer: [string, any][] = Array.isArray(denials.by_payer)
    ? denials.by_payer.map((p: any) => [p.payer ?? p.payer_name ?? "Payer", p])
    : Object.entries(denials.by_payer ?? {});
  const rates = byPayer.map(([, p]) => num(p?.denial_rate_lines_pct)).filter((x): x is number => x !== null);
  const maxRate = rates.length ? Math.max(...rates) : null;

  const days = num(ar.days_in_ar);
  const ncr = num(ar.net_collection_rate_pct);
  const over90 = num(ar.ar_over_90_pct);
  const lvl = {
    denial: maxRate === null ? "none" : maxRate < 5 ? "good" : maxRate <= 10 ? "fair" : "bad",
    days: days === null ? "none" : days < 35 ? "good" : days <= 50 ? "fair" : "bad",
    ncr: ncr === null ? "none" : ncr >= 96 ? "good" : ncr >= 90 ? "fair" : "bad",
    over90: over90 === null ? "none" : over90 < 15 ? "good" : over90 <= 25 ? "fair" : "bad",
  } as { denial: Level; days: Level; ncr: Level; over90: Level };
  const css = (x: string) => x.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const footer = `${d.org} · Tier 1 Revenue Audit · Page `;
  const printTitle = `${d.org} - Revenue Audit - ${d.run.period_end ?? ""}`;
  const printCss = `@media print {
  @page { size: letter portrait; margin: 0.5in;
    @bottom-left { content: "${css(footer)}" counter(page); font-size: 8pt; color: #555; }
    @bottom-right { content: "Estimates only – not a determination of overpayment."; font-size: 8pt; color: #555; }
  }
  html, body { background: #fff !important; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
}`;
  const onPrint = () => {
    const prev = document.title;
    document.title = printTitle;
    const restore = () => { document.title = prev; window.removeEventListener("afterprint", restore); };
    window.addEventListener("afterprint", restore);
    window.print();
  };

  return (
    <AppShell>
      <style>{printCss}</style>
      <header className="relative border-b border-border pb-6">
        <button type="button" onClick={onPrint} className={`${btnOutline} absolute right-0 top-0 print:hidden`}>Download PDF</button>
        <p className="text-base font-medium text-muted-foreground">{d.org}</p>
        <h1 className="mt-1 pr-40 print:pr-0 text-3xl font-bold sm:text-4xl">Tier 1 Revenue Audit</h1>
        <p className="mt-2 pr-40 text-muted-foreground print:pr-0">
          Data period: {period(d.run.period_start, d.run.period_end)} · Generated {fmtDateTime(d.run.completed_at ?? d.run.created_at)}
        </p>
      </header>

      <Summary report={d.report} runId={runId} canEdit={ctx.state === "ready" && ctx.canEdit} onDone={() => setReload((n) => n + 1)} />

      <Headline usd={t.headline_usd} high={Number(ci.high) || 0} medium={Number(ci.medium) || 0} />
      <MoneyList rows={MONEY_ROWS.map(([k, label]) => ({ label, value: money(t[k]) }))} />

      <section className="mt-10 grid gap-4 sm:grid-cols-2 print:mt-6 print:grid-cols-2">
        <Tile title="Denial rate" level={lvl.denial} value={maxRate === null ? "—" : `Highest ${maxRate}%`}>
          {byPayer.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {byPayer.map(([name, p]) => (
                <li key={name} className="flex justify-between"><span>{name}</span><span>{num(p?.denial_rate_lines_pct) ?? "—"}%</span></li>
              ))}
            </ul>
          )}
        </Tile>
        <Tile title="Days in A/R" level={lvl.days} value={days === null ? "—" : `${days} days`} note="Good under 35, fair 35–50" />
        <Tile title="Net collection rate" level={lvl.ncr} value={ncr === null ? "—" : `${ncr}%`} note="Target 96%" />
        <Tile title="A/R over 90 days" level={lvl.over90} value={over90 === null ? "—" : `${over90}%`} note="Target under 15%" />
      </section>

      <FindingsTable findings={d.findings} />
      <ChecksList jobs={d.jobs.map((j) => ({ id: j.id, name: j.engine ?? j.engine_name, status: j.status, note: (j.status === "skipped" || j.status === "failed") && j.error ? (typeof j.error === "string" ? j.error : JSON.stringify(j.error)) : null }))} />

      <div className="mt-10 flex flex-wrap gap-3 print:hidden">
        <button className={btn} type="button">Book a review call</button>
        <button className={btnOutline} type="button">Get the full documentation audit</button>
      </div>

      <Disclaimer />
    </AppShell>
  );
}

function Summary({ report, runId, canEdit, onDone }: { report: any; runId: string; canEdit: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const generate = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.functions.invoke("generate-narrative", { body: { run_id: runId } });
    setBusy(false);
    if (error) return setErr("We couldn't create the summary. Please try again.");
    onDone();
  };
  const p = report?.payload ?? {};
  const n = p.narrative ?? {};
  const paras: string[] = Array.isArray(n.paragraphs) ? n.paragraphs : [];
  const steps: string[] = Array.isArray(n.next_steps) ? n.next_steps : [];
  return (
    <section className="mt-8 break-inside-avoid rounded-lg border border-border p-5 print:mt-4 print:p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Executive summary</h2>
        {report && canEdit && (
          <button type="button" onClick={generate} disabled={busy} className="text-sm font-medium text-primary underline disabled:opacity-50 print:hidden">
            {busy ? "Refreshing…" : "Refresh summary"}
          </button>
        )}
      </div>
      {err && <div className="mt-3 print:hidden"><ErrorMsg msg={err} /></div>}
      {!report ? (
        <div className="mt-3">
          <p className="text-muted-foreground">Summary not ready</p>
          <button type="button" onClick={generate} disabled={busy} className={`${btn} mt-3 print:hidden`}>
            {busy ? "Writing your summary…" : "Create summary"}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-3 space-y-3 text-base leading-relaxed print:text-sm">
            {paras.map((t, i) => <p key={i}>{t}</p>)}
          </div>
          {steps.length > 0 && (
            <div className="mt-4">
              <h3 className="font-semibold">Recommended next steps</h3>
              <ol className="mt-2 list-decimal space-y-1 pl-6 print:text-sm">
                {steps.map((t, i) => <li key={i}>{t}</li>)}
              </ol>
            </div>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            {p.narrative_source === "claude"
              ? "Written with AI from your audit numbers; every number checked against the report."
              : "Summary generated from your audit numbers."}
          </p>
        </>
      )}
    </section>
  );
}
