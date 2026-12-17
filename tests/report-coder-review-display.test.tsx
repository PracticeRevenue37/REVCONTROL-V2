import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import savedJson from "./fixtures/az-family-report-saved-17926b91.json";
import overviewJson from "./fixtures/az-family-overview-v1.json";
import type { OverviewV1 } from "@/lib/overview-v1";
import { fixClaimCount } from "@/lib/overview-v1";
import type { ReportPayload } from "@/types";
import { OverviewV1 as OverviewComponent } from "@/components/report/OverviewV1";
import { buildRcmReport } from "@/lib/report-to-rcm";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ctx: null }) }));
vi.mock("@/lib/hooks", () => ({ useAsync: () => ({ loading: false, data: [], error: null }) }));
vi.mock("@/lib/router-compat", () => ({
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string }) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => vi.fn(),
}));

const overview = overviewJson as OverviewV1;
const saved = { ...(savedJson as unknown as ReportPayload), overview_v1: overview };
const reportId = "de54e3cf-1368-4291-8b2a-c7c85349dcac";
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

type Fix = OverviewV1["recommended_fixes"][number];
const fix = (over: Partial<Fix>): Fix => ({
  id: "f",
  engine: "ncci",
  category: "x",
  severity: "medium",
  title: "t",
  fix_recommendation: "r",
  dollar_impact: 0,
  priority_score: null,
  ...over,
});

describe("coder review display rules", () => {
  it("shows a claim count only when one saved figure matches the finding exactly", () => {
    const base = { ...overview, recommended_fixes: [] as Fix[] };
    const under = fix({ id: "u1", engine: "underpayment" });
    expect(fixClaimCount(under, { ...base, recommended_fixes: [under] })).toBe(overview.underpayments.claims);
    const under2 = fix({ id: "u2", engine: "underpayment" });
    expect(fixClaimCount(under, { ...base, recommended_fixes: [under, under2] })).toBeNull();

    const denial = fix({ id: "d1", engine: "denials", category: "missing_info" });
    const row = { category: "missing_info", metric_key: "denial_cat:missing_info", lines: 3, claims: 2, amount_usd: 10 };
    expect(fixClaimCount(denial, { ...base, recommended_fixes: [denial], denials_by_root_cause: [row] })).toBe(2);
    expect(fixClaimCount(denial, { ...base, recommended_fixes: [denial], denials_by_root_cause: [] })).toBeNull();
    expect(fixClaimCount(fix({ engine: "ncci" }), { ...base, recommended_fixes: [] })).toBeNull();
  });

  it("labels underpayments as service lines with the distinct claim count", () => {
    const output = text(renderToStaticMarkup(<OverviewComponent p={saved} reportId={reportId} readOnly />));
    expect(output).toContain(`${overview.underpayments.lines.toLocaleString("en-US")} service lines`);
    expect(output).toContain(`across ${overview.underpayments.claims.toLocaleString("en-US")} claims`);
    expect(output).not.toMatch(/claims · \$[\d,.]+ *Underpayments|\d+ claims · \d+ lines/);
  });

  it("shows compliance risks as a table with the requested columns", () => {
    const report = buildRcmReport(saved);
    const blocks = report.pages.filter((page) => page.title.startsWith("Compliance risks")).flatMap((page) => page.blocks);
    expect(blocks.length).toBeGreaterThan(0);
    const header = blocks.find((block) => block.kind === "columns");
    expect(header?.cells).toEqual(["Issue", "Severity", "Provider", "Amount at risk", "Next step"]);
    expect(header?.widths?.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1);
    expect(JSON.stringify(blocks)).not.toContain('"Claims"');
    expect(blocks.filter((block) => block.kind === "columns")).toHaveLength(1);
    const rows = blocks.filter((block) => block.kind === "row");
    expect(rows.every((row) => (row.details?.length ?? 0) === (row.cells?.length ?? -1))).toBe(true);
  });


  it("renders compliance detail text smaller than the issue title (about 85%)", () => {
    const browser = readFileSync("src/components/report-rcm/Report.tsx", "utf8");
    const pdf = readFileSync("src/backend/fns/report-pdf-renderer.server.ts", "utf8");
    expect(browser).toContain('fontSize: "85%"');
    expect(pdf).toContain("size: 6.8, color: muted");
    expect(pdf).toContain("wrap(details[i] as string, font, 6.8,");
    expect(6.8 / 8).toBeCloseTo(0.85, 2);
  });

  it("drops the Modifier 25 criteria row from What was checked but keeps the NCCI edits row", () => {
    const report = buildRcmReport(saved);
    const criteria = report.pages.find((page) => page.title === "What was checked");
    expect(criteria).toBeDefined();
    const rows = JSON.stringify(criteria?.blocks ?? []);
    expect(rows).not.toContain("Modifier 25");
    expect(rows).toContain("NCCI PTP edits");
  });
});
