import { usd } from "@/lib/format";
import { reportHeadline } from "@/lib/headline";
import type { ReportPayload } from "@/types";

export function documentationCover(p: ReportPayload) {
  const sampled = p.tier2?.encounters_sampled;
  const missing = p.tier2?.notes_unavailable;
  const reviewed = sampled == null || missing == null ? null : sampled - missing;
  const estimate = reportHeadline(p);
  const accuracy = p.tier2?.accuracy_pct;
  return {
    stats: [
      { value: estimate == null ? "-" : usd(estimate), label: p.headline.label },
      { value: accuracy == null ? "-" : `${accuracy}%`, label: "Coding accuracy in the sample" },
      { value: reviewed == null ? "-" : String(reviewed), label: "Encounters reviewed" },
      {
        value: String(
          Object.values(p.headline.compliance ?? {}).reduce((s, n) => s + Number(n || 0), 0),
        ),
        label: "Documentation risk items",
      },
    ],
    scope:
      sampled == null
        ? "The audit focused on sampled visit documentation."
        : `The audit randomly sampled ${sampled} ${sampled === 1 ? "encounter" : "encounters"} for chart-note review.${missing ? ` Notes were unavailable for ${missing}.` : ""}`,
    standard:
      "AI evaluated what the available chart notes supported. Coding findings went through coder quality review.",
  };
}

export function documentationTitle(title: string, procedureOnly = false) {
  return /^E\/M none not supported(?: by the note)?\.?$/i.test(title)
    ? `No separate E/M supported${procedureOnly ? " (procedure-only visit)" : ""}`
    : title;
}
