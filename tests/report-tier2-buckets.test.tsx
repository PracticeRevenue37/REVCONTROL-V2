import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReportPayload } from "@/types";
import { Scorecards } from "@/components/report/Scorecards";
import { tier2BucketRows } from "@/lib/report-to-rcm";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ctx: null }) }));
vi.mock("@/lib/hooks", () => ({ useAsync: () => ({ loading: false, data: [], error: null }) }));
vi.mock("@/lib/router-compat", () => ({
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

function card(over: Record<string, unknown>) {
  return {
    provider_id: "p1",
    name: "Synthetic Provider",
    specialty: null,
    accuracy_pct: 88,
    band: "Needs improvement",
    overcode_pct: 6,
    undercode_pct: 3,
    encounters_reviewed: 20,
    em_distribution: null,
    mod25_rate_pct: 0,
    top_issues: [],
    education_focus: null,
    dollars_missed: 0,
    dollars_at_risk: 0,
    same_fee_pct: 2,
    documentation_gap_pct: 1,
    not_priced_pct: 0,
    documentation_gap_at_risk_usd: 120,
    ...over,
  };
}

const tier2 = (scorecards: unknown[], extra: Record<string, unknown> = {}) =>
  ({
    meta: { tier: 2 },
    scorecards,
    tier2: {
      encounters_sampled: 20,
      lines_reviewed: 100,
      accuracy_pct: 88,
      undercoding: { sample_usd: 0, annual_estimate_usd: 0, label: "u" },
      overcoding: { sample_usd: 0, projected_low_usd: 0, projected_high_usd: 0, label: "o" },
      ...extra,
    },
  }) as unknown as ReportPayload;

describe("Tier 2 scorecards show the five buckets", () => {
  it("shows same fee, documentation gap and its at-risk amount", () => {
    const out = text(renderToStaticMarkup(<Scorecards p={tier2([card({})])} />));
    expect(out).toContain("Same fee (coding error, no fee impact) 2.0%");
    expect(out).toContain("Documentation gap 1.0%");
    expect(out).toContain("Documentation gap at risk (est.) $120.00");
  });

  it("shows not priced only when it is non-zero", () => {
    const zero = text(
      renderToStaticMarkup(<Scorecards p={tier2([card({ not_priced_pct: 0 })])} />),
    );
    expect(zero).not.toContain("Not priced (fee missing)");
    const some = text(
      renderToStaticMarkup(<Scorecards p={tier2([card({ not_priced_pct: 4.5 })])} />),
    );
    expect(some).toContain("Not priced (fee missing) 4.5%");
  });

  it("does not show the bucket row for older payloads without the new fields", () => {
    const old = card({});
    delete (old as Record<string, unknown>).documentation_gap_pct;
    const out = text(renderToStaticMarkup(<Scorecards p={tier2([old])} />));
    expect(out).not.toContain("Same fee");
  });

  it("shows the documentation gap at-risk figure in the top summary when the payload has it", () => {
    const out = text(
      renderToStaticMarkup(
        <Scorecards
          p={tier2([card({})], {
            documentation_gap: {
              at_risk_sample_usd: 1234.5,
              label: "Documentation gap: not counted.",
            },
          })}
        />,
      ),
    );
    expect(out).toContain("Documentation gap at risk (sample) $1,234.50");
  });
});

describe("RCM print copy uses the same bucket figures as the web scorecards", () => {
  it("rows carry the same percentages and cents as the web card", () => {
    const p = tier2([card({ documentation_gap_at_risk_usd: 120, not_priced_pct: 4.5 })]);
    expect(tier2BucketRows(p)).toEqual([["Synthetic Provider", "2.0%", "1.0%", "$120.00", "4.5%"]]);
    const web = text(renderToStaticMarkup(<Scorecards p={p} />));
    expect(web).toContain("Documentation gap at risk (est.) $120.00");
    expect(web).toContain("Not priced (fee missing) 4.5%");
  });

  it("older payloads without the bucket fields give dashes, not zeros", () => {
    const old = card({});
    for (const k of [
      "same_fee_pct",
      "documentation_gap_pct",
      "not_priced_pct",
      "documentation_gap_at_risk_usd",
    ])
      delete (old as Record<string, unknown>)[k];
    expect(tier2BucketRows(tier2([old]))[0].slice(1, 3)).toEqual(["-", "-"]);
  });
});
