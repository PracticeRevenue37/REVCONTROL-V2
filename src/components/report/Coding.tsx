import type { ReportPayload } from "@/types";
import { Alert, Badge, Table } from "@/components/ui";
import { pct } from "@/lib/format";
import { Bars, Section } from "./common";
import { emPeerLabel } from "./Cover";

export function Coding({ p }: { p: ReportPayload }) {
  const c = p.coding;
  const peer = emPeerLabel(p.meta.ref_versions?.em_benchmarks);
  return (
    <div>
      <Alert kind="info">
        These are screening patterns, not coding errors. Coding accuracy needs the documentation
        audit (Tier 2).
      </Alert>
      <Section title={`E/M level distribution vs ${peer}`}>
        <div className="grid gap-6 lg:grid-cols-2">
          {c.em.map((e) => {
            const data = Object.keys(e.share_pct).map((code) => ({
              code,
              provider: e.share_pct[code],
              benchmark: e.benchmark_pct?.[code] ?? null,
            }));
            return (
              <div
                key={e.provider + e.patient_type}
                className="rounded-md border border-slate-200 p-4"
              >
                <div className="mb-2 flex items-center justify-between">
                  <div className="font-medium">
                    {e.provider} · {e.patient_type} patients
                  </div>
                  {e.status === "insufficient_data" ? (
                    <Badge>Not enough data ({e.lines} lines)</Badge>
                  ) : e.status === "no_benchmark" || e.benchmark_top2_pct === null ? (
                    <Badge>Not enough data · no CMS peer benchmark for this specialty</Badge>
                  ) : (
                    <Badge
                      tone={
                        Math.abs(e.share_top2_pct - (e.benchmark_top2_pct ?? e.share_top2_pct)) > 15
                          ? "amber"
                          : "green"
                      }
                    >
                      Top 2 levels {pct(e.share_top2_pct)} vs {pct(e.benchmark_top2_pct)}
                    </Badge>
                  )}
                </div>
                <Bars
                  data={data}
                  x="code"
                  height={200}
                  bars={[
                    { key: "provider", label: "Provider %" },
                    { key: "benchmark", label: `${peer} %` },
                  ]}
                />
              </div>
            );
          })}
        </div>
      </Section>
      <Section
        title="Modifier 25 with minor procedures"
        subtitle={`Practice average ${pct(c.mod25_practice_pct)} · review above ${pct(c.mod25_threshold_pct, 0)}`}
      >
        <Table
          rows={c.mod25}
          rowKey={(r) => r.provider}
          columns={[
            { key: "provider", header: "Provider" },
            {
              key: "em_with_minor_procedure",
              header: "E/M with a 0/10-day procedure",
              className: "text-right",
            },
            { key: "with_25", header: "With modifier 25", className: "text-right" },
            {
              key: "mod25_rate_pct",
              header: "Rate",
              className: "text-right",
              render: (r) => (
                <span
                  className={
                    r.mod25_rate_pct > (c.mod25_threshold_pct ?? 80)
                      ? "font-semibold text-amber-700"
                      : ""
                  }
                >
                  {pct(r.mod25_rate_pct)}
                  {r.mod25_rate_pct > (c.mod25_threshold_pct ?? 80) ? " (review)" : ""}
                </span>
              ),
            },
          ]}
        />
      </Section>
      <Section title="Modifier 59 / X{EPSU} on lines that bypass an NCCI edit">
        <Table
          rows={c.mod59}
          rowKey={(r) => r.provider}
          empty="No bundled procedure pairs found."
          columns={[
            { key: "provider", header: "Provider" },
            { key: "ptp_pairs", header: "Edit pairs", className: "text-right" },
            { key: "with_59_x", header: "With 59/X", className: "text-right" },
            {
              key: "rate_pct",
              header: "Rate",
              className: "text-right",
              render: (r) => pct(r.rate_pct),
            },
          ]}
        />
        {Number(c.global_period_lines) > 0 && (
          <p className="mt-2 text-sm text-amber-700">
            {c.global_period_lines} visits were billed inside a surgical global period without an
            exception modifier.
          </p>
        )}
      </Section>
    </div>
  );
}
