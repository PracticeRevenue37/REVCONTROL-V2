import type { Finding } from "@/types";

export type QuickWin = {
  finding_id: string;
  title: string;
  category: string | null;
  engine: string;
  dollar_impact: number | null;
  fix: string | null;
};
export type QuickWinsPayload = { count: number; items: QuickWin[] };

export const QUICK_WIN_MAX = 5;

/** Deterministic top-5 "fix first" findings. Compliance, exclusion, possible-match, chart-review
 *  and estimate-only (no dollar) findings never qualify. Dollars come from the finding, never AI. */
export function computeQuickWins(findings: Finding[]): QuickWin[] {
  return findings
    .filter(
      (f) =>
        f.direction !== "compliance" &&
        f.direction !== "info" &&
        f.engine !== "exclusion" &&
        f.engine !== "chart_review" &&
        f.category !== "possible_match" &&
        typeof f.dollar_impact === "number" &&
        f.dollar_impact > 0,
    )
    .sort((a, b) => b.dollar_impact! - a.dollar_impact! || a.id.localeCompare(b.id))
    .slice(0, QUICK_WIN_MAX)
    .map((f) => ({
      finding_id: f.id,
      title: f.title,
      category: f.category ?? null,
      engine: f.engine,
      dollar_impact: f.dollar_impact,
      fix: f.fix ?? null,
    }));
}

export function quickWinsPayload(wins: QuickWin[]): QuickWinsPayload {
  return { count: wins.length, items: wins };
}

/** Free-plan shape: titles + count only. Mirrors the report_free_view SQL trim. */
export function quickWinsFreeView(p: QuickWinsPayload) {
  return { count: p.count, items: p.items.map((w) => ({ title: w.title, category: w.category })) };
}
