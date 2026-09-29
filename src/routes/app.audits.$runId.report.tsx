import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { AppShell, btn, btnOutline, ErrorMsg } from "@/components/onboarding/ui";
import { useOrgContext } from "@/lib/onboarding";
import { fmtDateTime, money, moneyRound, period } from "@/lib/audit-format";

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

const DISCLAIMER =
  "This report is based on a limited screening sample and data provided by the practice. Findings identify potential areas of risk and opportunity and are not a determination of overpayment, fraud, or legal liability. Dollar amounts are estimates. Practices with potential overpayment findings should consult qualified healthcare counsel before taking action.";

const MONEY_ROWS: [string, string][] = [
  ["recoverable_denials_usd", "Recoverable denials"],
  ["preventable_future_denials_usd", "Preventable future denials"],
  ["underpayments_usd", "Underpayments"],
  ["aged_ar_at_risk_usd", "Aged A/R at risk"],
  ["em_undercoding_usd", "E/M undercoding"],
  ["bundling_denials_avoidable_usd", "Avoidable bundling denials"],
];

type Level = "good" | "fair" | "bad" | "none";
const LEVEL: Record<Level, [string, string]> = {
  good: ["Good", "border-green-300 bg-green-50 text-green-800"],
  fair: ["Fair", "border-amber-300 bg-amber-50 text-amber-800"],
  bad: ["Needs attention", "border-red-300 bg-red-50 text-red-800"],
  none: ["No data", "border-border bg-muted text-muted-foreground"],
};
const num = (v: unknown) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));

const SEV: Record<string, string> = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-muted text-foreground",
};
const JOB: Record<string, string> = {
  done: "bg-green-100 text-green-800",
  skipped: "bg-amber-100 text-amber-800",
  failed: "bg-red-100 text-red-800",
};

type Data = { run: any; org: string; jobs: any[]; findings: any[]; report: any };

function Report() {
  const { runId } = Route.useParams();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false);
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

      <section className="mt-8 flex flex-col gap-6 md:flex-row md:items-center">
        <div className="flex-1">
          <p className="text-5xl font-bold text-green-700 sm:text-6xl">{moneyRound(t.headline_usd)}</p>
          <p className="mt-2 text-lg text-muted-foreground">Estimated annual revenue opportunity</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Compliance items</p>
          <span className="rounded-md border border-red-300 bg-red-50 px-4 py-2 font-semibold text-red-800">High risk: {Number(ci.high) || 0}</span>
          <span className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 font-semibold text-amber-800">Medium risk: {Number(ci.medium) || 0}</span>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Where the money is</h2>
        <div className="mt-3 divide-y divide-border rounded-lg border border-border">
          {MONEY_ROWS.map(([k, label]) => (
            <div key={k} className="flex justify-between px-4 py-3 text-base">
              <span>{label}</span><span className="font-semibold">{money(t[k])}</span>
            </div>
          ))}
        </div>
      </section>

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

      <section className="mt-10 print:mt-0 print:break-before-page">
        <h2 className="text-xl font-semibold">Top findings</h2>
        {d.findings.length === 0 ? (
          <p className="mt-3 text-muted-foreground">No findings for this audit.</p>
        ) : (
          <div className="mt-3 overflow-x-auto print:overflow-visible rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr><th className="p-3">Finding</th><th className="p-3">Severity</th><th className="p-3 text-right">Impact</th><th className="p-3">How to fix</th></tr>
              </thead>
              <tbody>
                {d.findings.map((f, i) => (
                  <tr key={f.id} className={`break-inside-avoid border-t border-border align-top ${!all && i >= 10 ? "hidden print:table-row" : ""}`}>
                    <td className="p-3"><p className="font-semibold">{f.title}</p><p className="text-muted-foreground">{f.detail}</p></td>
                    <td className="p-3"><span className={`rounded px-2 py-0.5 text-xs font-semibold capitalize ${SEV[f.severity] ?? "bg-muted text-foreground"}`}>{f.severity ?? "—"}</span></td>
                    <td className="whitespace-nowrap p-3 text-right font-semibold">{Number(f.dollar_impact) ? money(f.dollar_impact) : "—"}</td>
                    <td className="p-3">{f.fix_recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d.findings.length > 10 && (
          <button className={`${btnOutline} mt-3 print:hidden`} onClick={() => setAll((a) => !a)}>
            {all ? "Show top 10" : `Show all (${d.findings.length})`}
          </button>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Checks run</h2>
        <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
          {d.jobs.map((j) => (
            <li key={j.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{j.engine ?? j.engine_name}</span>
                <span className={`rounded px-2 py-0.5 text-xs font-semibold capitalize ${JOB[j.status] ?? "bg-muted"}`}>{j.status}</span>
              </div>
              {(j.status === "skipped" || j.status === "failed") && j.error && (
                <p className="mt-1 text-sm text-muted-foreground">{typeof j.error === "string" ? j.error : JSON.stringify(j.error)}</p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-10 flex flex-wrap gap-3 print:hidden">
        <button className={btn} type="button">Book a review call</button>
        <button className={btnOutline} type="button">Get the full documentation audit</button>
      </div>

      <aside className="mt-10 break-inside-avoid rounded-lg border border-border bg-muted p-5 text-sm text-muted-foreground">{DISCLAIMER}</aside>
    </AppShell>
  );
}

function Tile({ title, level, value, note, children }: { title: string; level: Level; value: string; note?: string; children?: React.ReactNode }) {
  const [label, cls] = LEVEL[level];
  return (
    <div className={`break-inside-avoid rounded-lg border p-5 ${cls}`}>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <span className="text-sm font-semibold">{label}</span>
      </div>
      <p className="mt-2 text-3xl font-bold">{value}</p>
      {note && <p className="mt-1 text-sm">{note}</p>}
      {children}
    </div>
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
