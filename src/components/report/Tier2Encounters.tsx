import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Badge, Loadable } from "@/components/ui";
import { date, usd } from "@/lib/format";
import { Section } from "./common";
import { documentationTitle } from "@/lib/documentation-report";
import { CERTIFIED_REVIEWER_LABEL } from "@/lib/reviewer-certifications";

type Enc = {
  encounter_id: string;
  dos: string;
  provider: string;
  stratum: string;
  note_status: string;
  billed: string;
  reviewed_by_certified?: boolean;
  findings: {
    title: string;
    direction: string;
    billed: string | null;
    supported: string | null;
    rationale: string | null;
    evidence: string[] | null;
    dollar_impact: number;
  }[];
};

/** Billed vs supported per sampled encounter, with rationale and quoted evidence (client-visible after QA). */
export function Tier2Encounters({ runId }: { runId: string }) {
  const state = useAsync(() => rpc<Enc[]>("tier2_encounter_detail", { p_run: runId }), [runId]);
  return (
    <Section title="Encounter detail">
      <Loadable state={state}>
        {(rows) => (
          <div className="space-y-3">
            {rows.map((e) => (
              <div
                key={e.encounter_id}
                className="report-section rounded-md border border-slate-200 p-4 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium">
                    {e.provider} · {date(e.dos)}
                  </div>
                  <div className="flex gap-2">
                    <Badge>{e.stratum?.replace(":", " · ").replace("_", " ")}</Badge>
                    {e.note_status === "unavailable" && (
                      <Badge tone="amber">Note not available</Badge>
                    )}
                    {e.findings.length === 0 ? (
                      <Badge tone="green">Supported as billed</Badge>
                    ) : (
                      <Badge tone="amber">{e.findings.length} finding(s)</Badge>
                    )}
                    {e.reviewed_by_certified === true && (
                      <Badge tone="green">{CERTIFIED_REVIEWER_LABEL}</Badge>
                    )}
                  </div>
                </div>
                <div className="mt-1 text-slate-500">Billed: {e.billed}</div>
                {e.findings.map((f, i) => (
                  <div key={i} className="mt-3 border-l-2 border-amber-300 pl-3">
                    <div className="font-medium">
                      {documentationTitle(
                        f.title,
                        f.billed === "none" &&
                          /\b\d{5}\b/.test(e.billed ?? "") &&
                          !/\b(?:99\d{3}|G0463)\b/i.test(e.billed ?? ""),
                      )}{" "}
                      {Number(f.dollar_impact) > 0 && (
                        <span
                          className={
                            f.direction === "undercode" ? "text-brand-800" : "text-amber-700"
                          }
                        >
                          ({usd(f.dollar_impact)})
                        </span>
                      )}
                    </div>
                    {f.rationale && <div className="text-slate-600">{f.rationale}</div>}
                    {(f.evidence ?? []).filter(Boolean).map((q, j) => (
                      <blockquote key={j} className="mt-1 italic text-slate-500">
                        "{q}"
                      </blockquote>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Loadable>
    </Section>
  );
}
