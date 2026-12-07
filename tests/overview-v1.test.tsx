import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import savedJson from "./fixtures/az-family-report-saved-17926b91.json";
import overviewJson from "./fixtures/az-family-overview-v1.json";
import type { MetricClaim, OverviewV1 } from "@/lib/overview-v1";
import { metricClaimCsvRow, metricLabel, metricPath } from "@/lib/overview-v1";
import type { ReportPayload } from "@/types";
import { ReportView } from "@/components/report/ReportView";
import { OverviewV1 as OverviewComponent } from "@/components/report/OverviewV1";
import { buildRcmReport } from "@/lib/report-to-rcm";
import { RcmReport } from "@/components/report-rcm/Report";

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

describe("saved Overview v1", () => {
  it("renders the approved Az figures without inventing sample metrics", () => {
    const html = renderToStaticMarkup(<OverviewComponent p={saved} reportId={reportId} readOnly />);
    const output = text(html);
    for (const expected of ["72.9%", "6.02%", "13.6%", "47.7%", "62.7 days", "$88,712.90", "$17,480.00", "$2,855.00", "$3,765.00", "$2,445.00", "A/R reconciliation write-off"]) expect(output).toContain(expected);
    expect(output).toContain("34 no-response + 36 denied-open + 11 rejected-open");
    expect(output).not.toContain("[Provider A]");
    expect(output).not.toContain("95%+");
    expect(output).not.toContain("Aetna auth denials up");
    expect(output).toContain("CIGNA");
  });

  it("links only with the report ID and metric key", () => {
    const path = metricPath(reportId, "denial_cat:missing_info");
    expect(path).toBe(`/app/reports/${reportId}/metrics/denial_cat%3Amissing_info`);
    expect(path).not.toMatch(/claim|patient|payer_id/i);
    const html = renderToStaticMarkup(<OverviewComponent p={saved} reportId={reportId} readOnly />);
    expect(html).toContain(`href="${path}"`);
    expect(metricLabel("denial_cat:missing_info")).toBe("Missing information denials");
  });

  it("keeps the new Overview as the default while preserving existing detailed tabs", () => {
    const html = renderToStaticMarkup(<ReportView p={saved} reportId={reportId} liveData readOnly />);
    expect(text(html)).toContain("Audit summary");
    expect(text(html)).toContain("Revenue cycle KPIs");
    expect(text(html)).toContain("Summary");
    expect(text(html)).toContain("All findings");
    expect(text(html)).toContain("Audit criteria");
  });

  it("gives older reports a clear fallback without changing their saved payload", () => {
    const old = savedJson as unknown as ReportPayload;
    const html = renderToStaticMarkup(<ReportView p={old} readOnly liveData={false} />);
    expect(text(html)).toContain("Re-run audit to see this view.");
    expect(old.overview_v1).toBeUndefined();
  });

  it("uses the same saved figures in browser print and server-PDF input", () => {
    const report = buildRcmReport(saved);
    const pages = report.pages.filter((page) => ["Overview", "Revenue cycle KPIs", "Recovery and losses", "A/R and denial trends", "Denials by payer", "Recommended fixes", "Audit record"].includes(page.nav));
    expect(pages.map((page) => page.nav)).toEqual(["Overview", "Revenue cycle KPIs", "Recovery and losses", "A/R and denial trends", "Denials by payer", "Recommended fixes", "Audit record"]);
    const serialized = JSON.stringify(report);
    for (const expected of ["72.9%", "6.02%", "$88,712.90", "$17,480.00", "A/R reconciliation write-off"]) expect(serialized).toContain(expected);
    expect(text(renderToStaticMarkup(<RcmReport report={report} />))).toContain("Missing payments: 81 claims / $17,480 billed");
  });

  it("exports only masked identifiers from the authorized claim row", () => {
    const row: MetricClaim = {
      total_count: 1, claim_id: "claim-private-id", claim_line_id: "line-private-id", claim_number: "••0823", dos: "2026-11-01", payer_id: "payer-private-id", payer_name: "CIGNA", provider_id: "provider-private-id", provider_name: "Synthetic Provider", cpt: "99213", billed: 100, expected: null, paid: 0, balance: 100, amount: 100, status: "denied", denial_code: "CO-11", patient_masked: "••ab12",
    };
    const csv = metricClaimCsvRow(row);
    expect(csv.claim_number).toBe("••0823");
    expect(csv.patient_masked).toBe("••ab12");
    expect(JSON.stringify(csv)).not.toContain("claim-private-id");
    expect(JSON.stringify(csv)).not.toContain("payer-private-id");
  });
});
