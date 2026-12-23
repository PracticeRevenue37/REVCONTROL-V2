import { usd } from "@/lib/format";
import { reportHeadline } from "@/lib/headline";
import type { ReportPayload } from "@/types";
import { headlineTotal } from "@/lib/headline";
import { practiceScore } from "@/lib/insights";

export function reportCoverStats(p: ReportPayload) {
  if (p.meta.tier === 2) return documentationCover(p).stats;
  const score = practiceScore(p);
  const denial = p.kpis?.find(k => k.key === "denial_rate");
  const ar = p.kpis?.find(k => k.key === "ar_over_90");
  return [
    { value: usd(headlineTotal(p.headline)), label: "Estimated annual revenue opportunity" },
    denial?.value != null
      ? { value: `${denial.value}%`, label: "Highest payer denial rate (target under 5%)" }
      : { value: ar?.value != null ? `${ar.value}%` : "-", label: "of A/R over 90 days" },
    { value: String(Object.values(p.headline?.compliance ?? {}).reduce((s, n) => s + Number(n || 0), 0)), label: "Compliance risk items (not in the dollar figure)" },
    { value: score.total == null ? "-" : `${score.total}/100`, label: "Practice score (target 85+)" },
  ];
}

/**
 * Correct checks behind the accuracy the report shows. The stored accuracy is (lines - every error) / lines
 * over all five buckets (overcode, undercode, same fee, documentation gap, not priced), so the correct count
 * is the accuracy applied to the lines reviewed. Counting only over- and undercoding would overstate it.
 */
export function codingCheckCounts(p: ReportPayload) {
  const total = p.tier2?.lines_reviewed;
  const accuracy = p.tier2?.accuracy_pct;
  if (total == null || accuracy == null || total <= 0 || (p as { plan_locked?: boolean }).plan_locked) return null;
  const correct = Math.min(total, Math.max(0, Math.round((total * accuracy) / 100)));
  return { correct, total };
}

/** Documentation-gap rows are compliance risk at risk if audited, not a priced error. */
export function isDocumentationGap(f: { engine: string; direction: string }) {
  return f.engine === "chart_review" && f.direction === "compliance";
}

export function documentationGapLabel(amount: number) {
  return `Documentation gap · ${usd(Number(amount) || 0)} at risk if audited`;
}

export function documentationCover(p: ReportPayload) {
  const sampled = p.tier2?.encounters_sampled;
  const missing = p.tier2?.notes_unavailable;
  const reviewed = sampled == null || missing == null ? null : sampled - missing;
  const estimate = reportHeadline(p);
  const accuracy = p.tier2?.accuracy_pct;
  const counts = codingCheckCounts(p);
  return {
    stats: [
      { value: estimate == null ? "-" : usd(estimate), label: p.headline.label },
      { value: accuracy == null ? "-" : `${accuracy}%`, label: counts == null ? "Coding accuracy in the sample" : `Coding accuracy in the sample (${counts.correct} of ${counts.total} checks correct)` },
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
