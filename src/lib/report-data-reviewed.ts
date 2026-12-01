import type { ReportPayload } from "@/types";

/** Read only the saved snapshot: current claims may have changed since publication. */
export function dataReviewed(p: ReportPayload) {
  const saved = p.data_reviewed;
  const trend = p.revenue_cycle?.collections_trend;
  const sum = (key: "charges" | "payments") => trend?.length
    ? trend.reduce((n, v) => n + Math.round(Number(v[key]) * 100), 0) / 100
    : null;
  return {
    claims: saved?.claims ?? null,
    lines: saved?.lines ?? null,
    billed: saved?.billed ?? sum("charges"),
    paid: saved?.paid ?? sum("payments"),
    denied_claims: saved?.denied_claims ?? null,
    fully_denied: saved?.fully_denied ?? null,
    partially_denied: saved?.partially_denied ?? null,
    rejections: p.supplemental_audit?.rejections?.status === "ok" ? p.supplemental_audit.rejections.rejected_claims : null,
    ar_as_of: p.revenue_cycle?.ar_as_of ?? null,
  };
}