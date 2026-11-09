import type { ReportPayload } from "@/types";
import { Table } from "@/components/ui";
import { pct, usd } from "@/lib/format";
import { NotEnoughData, Section } from "./common";

export function Workflow({ p }: { p: ReportPayload }) {
  const w = p.workflow;
  if (w.score === undefined) return <NotEnoughData message={w.skipped} />;
  const tone =
    w.band === "high"
      ? "text-red-700 border-red-200 bg-red-50"
      : w.band === "medium"
        ? "text-amber-700 border-amber-200 bg-amber-50"
        : "text-emerald-700 border-emerald-200 bg-emerald-50";
  return (
    <div>
      <Section
        title="Front-end workflow risk"
        subtitle={
          w.source === "inferred"
            ? "Estimated from denial codes (questionnaire not answered)"
            : "From your workflow questionnaire and denial codes"
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={`rounded-lg border p-4 ${tone}`}>
            <div className="text-xs font-medium uppercase">Risk score</div>
            <div className="text-3xl font-semibold">
              {w.score}
              <span className="text-base font-normal"> / 100</span>
            </div>
            <div className="text-xs">
              {w.band === "high" ? "High risk" : w.band === "medium" ? "Medium risk" : "Low risk"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs uppercase text-slate-500">
              Eligibility + prior auth denials (per year)
            </div>
            <div className="text-2xl font-semibold text-brand-800">
              {usd(w.elig_auth_denied_usd)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs uppercase text-slate-500">Share of denied dollars</div>
            <div className="text-2xl font-semibold">{pct(w.elig_auth_share_pct)}</div>
          </div>
        </div>
      </Section>
      {w.top_answers && w.top_answers.length > 0 && (
        <Section title="Answers that add the most risk">
          <Table
            rows={w.top_answers}
            rowKey={(r) => r.question}
            columns={[
              { key: "question", header: "Question" },
              { key: "answer", header: "Your answer" },
              { key: "points", header: "Risk points", className: "text-right" },
            ]}
          />
        </Section>
      )}
    </div>
  );
}
