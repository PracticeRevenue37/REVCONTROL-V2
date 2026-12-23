import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Finding, ReportPayload } from "@/types";
import { FindingsList } from "@/components/report/FindingsList";
import { FixFirst } from "@/components/report/Summary";
import {
  codingCheckCounts,
  documentationGapLabel,
  isDocumentationGap,
} from "@/lib/documentation-report";
import { criteriaRow } from "@/lib/report-to-rcm";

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
const payload = (over: Record<string, unknown>) =>
  ({ meta: { tier: 2 }, findings: [], checks: [], ...over }) as unknown as ReportPayload;

describe("correct checks match the accuracy the report shows", () => {
  it("84.11% of 107 checks is 90 correct, so 17 errors across all five buckets", () => {
    const c = codingCheckCounts(payload({ tier2: { lines_reviewed: 107, accuracy_pct: 84.11 } }));
    expect(c).toEqual({ correct: 90, total: 107 });
  });

  it("is not limited to over- and undercoding findings", () => {
    const withGaps = payload({
      tier2: { lines_reviewed: 107, accuracy_pct: 84.11 },
      findings: [
        {
          engine: "chart_review",
          category: "em_level",
          direction: "overcode",
          status: "qa_accepted",
        },
        {
          engine: "chart_review",
          category: "em_level",
          direction: "compliance",
          status: "qa_accepted",
        },
      ],
    });
    expect(codingCheckCounts(withGaps)).toEqual({ correct: 90, total: 107 });
  });

  it("a perfect sample is all correct; a missing accuracy or a locked plan shows no count", () => {
    expect(
      codingCheckCounts(payload({ tier2: { lines_reviewed: 50, accuracy_pct: 100 } })),
    ).toEqual({ correct: 50, total: 50 });
    expect(
      codingCheckCounts(payload({ tier2: { lines_reviewed: 50, accuracy_pct: null } })),
    ).toBeNull();
    expect(
      codingCheckCounts(
        payload({ tier2: { lines_reviewed: 50, accuracy_pct: 90 }, plan_locked: true }),
      ),
    ).toBeNull();
  });
});

describe("documentation gap is labelled as at risk", () => {
  const gap = { engine: "chart_review", direction: "compliance" };
  it("recognises compliance rows from chart review only", () => {
    expect(isDocumentationGap(gap)).toBe(true);
    expect(isDocumentationGap({ engine: "chart_review", direction: "overcode" })).toBe(false);
    expect(isDocumentationGap({ engine: "denials", direction: "compliance" })).toBe(false);
  });

  it("labels the amount as at risk if audited", () => {
    expect(documentationGapLabel(294)).toBe("Documentation gap · $294 at risk if audited");
  });

  it("the finding card shows the documentation-gap label, not a severity", () => {
    const f = {
      id: "g1",
      engine: "chart_review",
      category: "em_level",
      title: "Documentation gap on E/M 99213",
      detail: "Documentation gap: at risk if audited.",
      severity: "high",
      direction: "compliance",
      dollar_impact: 294,
      priority: null,
      fix: null,
      provider: null,
      provider_id: null,
      status: "qa_accepted",
    } as Finding;
    const out = text(renderToStaticMarkup(<FindingsList findings={[f]} noPayerResponse={null} />));
    expect(out).toContain("Documentation gap · $294 at risk if audited");
    expect(out).not.toContain("High");
  });
});

describe("criteria rows show what is present", () => {
  it("chart review is complete with reviewed encounters, not 'Not enough data'", () => {
    const row = criteriaRow(
      payload({ tier2: { encounters_sampled: 50, lines_reviewed: 107, accuracy_pct: 84.11 } }),
      "chart_review",
    );
    expect(row[3]).toBe("Complete");
    expect(row[2]).toContain("50 sampled encounters");
  });

  it("chart review with nothing reviewed stays 'Not enough data'", () => {
    expect(criteriaRow(payload({}), "chart_review")[3]).toBe("Not enough data");
  });

  it("denials show the denied claims present in the payload", () => {
    const row = criteriaRow(
      payload({
        data_reviewed: {
          claims: 500,
          lines: 900,
          billed: 1,
          paid: 1,
          denied_claims: 120,
          fully_denied: 47,
          partially_denied: 73,
        },
        denials: { status: "ok", by_payer: [], top_reasons: [], trend: [] },
      }),
      "denials",
    );
    expect(row[2]).toBe("120 denied claims in the period (47 fully, 73 partially denied)");
    expect(row[3]).toBe("Complete");
  });

  it("denials with no figures and no run are 'Not in this audit's scope'", () => {
    expect(
      criteriaRow(
        payload({ denials: { status: "ok", by_payer: [], top_reasons: [], trend: [] } }),
        "denials",
      )[3],
    ).toBe("Not in this audit's scope");
  });
});

describe("overview and scorecard wiring", () => {
  it("the overview list and the scorecard tile use the shared helpers", () => {
    const root = join(__dirname, "..");
    const overview = readFileSync(join(root, "src/components/report/AuditOverview.tsx"), "utf8");
    const scorecards = readFileSync(join(root, "src/components/report/Scorecards.tsx"), "utf8");
    expect(overview).toContain("isDocumentationGap(f)");
    expect(scorecards).toContain("checks correct");
    expect(scorecards).toContain("codingCheckCounts(p)");
  });
});

describe("documentation-gap cards on page 1", () => {
  const base = { id: "f1", category: "modifier", detail: null, status: "qa_accepted", priority: 50 };
  it("FixFirst labels a documentation gap as at risk, not by severity", () => {
    const gap = { ...base, engine: "chart_review", direction: "compliance", title: "Modifier 25 on 99214 not supported", severity: "high", dollar_impact: 294 } as unknown as Finding;
    const html = renderToStaticMarkup(<FixFirst findings={[gap]} />);
    expect(html).toContain("Documentation gap · $294 at risk if audited");
    expect(html).not.toContain("High");
  });
  it("FixFirst keeps severity and amount for an overcoding finding", () => {
    const over = { ...base, engine: "chart_review", direction: "overcode", title: "E/M 99215 billed, documentation supports 99213", severity: "high", dollar_impact: 120 } as unknown as Finding;
    const html = renderToStaticMarkup(<FixFirst findings={[over]} />);
    expect(html).toContain("High");
    expect(html).toContain("$120");
    expect(html).not.toContain("at risk if audited");
  });
});
