import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import latestJson from "./fixtures/az-family-report-latest.json";
import freeJson from "./fixtures/az-family-report-free.json";
import type { ReportPayload } from "@/types";
import { arSnapshot, reportSummary } from "@/lib/report-display";
import { reportWording } from "@/lib/report-wording";
import { groupReportFindings } from "@/lib/report-finding-groups";
import { benchmarks, practiceScore, roleActions, teamGaps } from "@/lib/insights";
import { buildRcmReport } from "@/lib/report-to-rcm";
import { dataReviewed } from "@/lib/report-data-reviewed";
import { ReportView } from "@/components/report/ReportView";
import { RcmReport } from "@/components/report-rcm/Report";
import { renderReportPdf } from "@/backend/fns/report-pdf-renderer.server";
import { PDFDocument } from "pdf-lib";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ctx: null }) }));
vi.mock("@/lib/hooks", () => ({ useAsync: () => ({ loading: false, data: [], error: null }) }));
vi.mock("@/lib/router-compat", () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>, useNavigate: () => vi.fn() }));
const latest = latestJson as unknown as ReportPayload;

describe("Az latest saved report, unchanged engine figures", () => {
  it("keeps underpayments at zero and exact opportunity $12,747.33", () => {
    expect(latest.underpayments.lines).toBe(0);
    expect(latest.underpayments.period_usd).toBe(0);
    expect(latest.headline.usd).toBe(12747.33);
  });
  it("keeps the full saved A/R: $43,357.90, five buckets, eight payer rows", () => {
    const ar = arSnapshot(latest);
    expect(latest.revenue_cycle.ar_as_of).toBe("2026-11-30");
    expect(latest.revenue_cycle.total_ar).toBe(43357.9);
    expect(ar.buckets.map(b => b.balance)).toEqual([15442.35,6370.4,2258.63,1985,17301.52]);
    expect(ar.payers.size).toBe(8);
  });
  it("retains all recorded rejection outcomes", () => {
    const r = latest.supplemental_audit?.rejections;
    expect(r).toMatchObject({ rejected_claims:69, open:11, open_over_48h:11, fixed_over_48h:53, average_days_to_fix:5.78, rejection_rate_pct:6.02 });
    expect((r?.rejected_claims ?? 0) - (r?.open ?? 0)).toBe(58);
  });
  it("retains the answered workflow score and seven benchmark rows", () => {
    expect(latest.workflow).toMatchObject({ source:"questionnaire", score:46 });
    expect(benchmarks(latest)).toHaveLength(7);
    expect(reportSummary(latest)).toEqual(latest.narrative?.paragraphs?.map(reportWording));
  });
  it("groups all nine CO-11 slices and retains the three F41.1 claims without altering scores", () => {
    const before = structuredClone(latest);
    const groups = groupReportFindings(latest.findings);
    const co = groups.filter(f => f.category === "dx_procedure_mismatch");
    expect(co).toHaveLength(1);
    expect(co[0]?.detail).toContain("99213 with F41.1 (3)");
    expect(latest).toEqual(before);
    expect(practiceScore(latest)).toEqual(practiceScore(before));
    expect(groups.reduce((s,f) => s + Math.round(f.dollar_impact*100),0)).toBe(latest.findings.reduce((s,f) => s + Math.round(f.dollar_impact*100),0));
  });
  it("makes the 4+4+2 NCCI slices deterministic under every rotation of input order", () => {
    const baseline = groupReportFindings(latest.findings);
    const ncci = baseline.find(f => f.title === "96127 + G0439: 10 encounters (never allowed together)");
    expect(ncci?.detail).toContain("Alex Testdoc");
    expect(ncci?.detail).toContain("Jordan Sample");
    expect(ncci?.detail).toContain("Riley Demo");
    for (let i=0; i<latest.findings.length; i++) {
      expect(groupReportFindings([...latest.findings.slice(i),...latest.findings.slice(0,i)])).toEqual(baseline);
    }
  });
  it("keeps Jordan's recorded enrollment finding and its Medium severity", () => {
    const f=latest.findings.find(f=>f.provider==="Jordan Sample" && f.category==="credentialing_denials");
    expect(f?.severity).toBe("medium");
    expect(f?.title).toContain("6 lines");
  });
  it("does not manufacture missing historical claim-count snapshots", () => {
    expect(dataReviewed(latest)).toMatchObject({claims:null,lines:null,denied_claims:null,billed:252315,paid:102189.95});
    const withSnapshot = { ...latest, data_reviewed: { claims:1147, lines:2022, billed:252315, paid:102189.95, denied_claims:139, fully_denied:110, partially_denied:29 } };
    expect(dataReviewed(withSnapshot)).toMatchObject(withSnapshot.data_reviewed);
  });
  it("renders the actual full and redacted payloads and handles empty Family medicine rules", () => {
    expect(() => renderToStaticMarkup(<ReportView p={latest} readOnly liveData={false} />)).not.toThrow();
    expect(() => renderToStaticMarkup(<ReportView p={freeJson as unknown as ReportPayload} readOnly liveData={false} />)).not.toThrow();
    expect(() => buildRcmReport(latest)).not.toThrow();
  });
  it("generates the latest full report PDF without losing the saved figures", async () => {
    const original=structuredClone(latest);
    const bytes=await renderReportPdf(buildRcmReport(latest));
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
    expect(latest).toEqual(original);
  },60000);
  it("reads a saved appendix instead of replacing it with today's mutable rows",()=>{
    const row={claim_number:"••1234",dos:"2026-11-01",cpt:"99213",modifiers:null,payer:"Synthetic",billed:150,allowed:0,paid:0,expected:null,variance:null,carc:"16",denial_category:"missing_info",appeal_deadline:"2026-12-15"};
    const p={...latest,appendix_snapshot:{denials:[row],underpayments:[]}};
    const rendered=buildRcmReport(p,{denials:[],underpayments:[]});
    expect(rendered.pages.filter(p=>p.title.startsWith("A.")).flatMap(p=>p.blocks.filter(b=>b.kind==="row"))).toHaveLength(1);
    expect(p.appendix_snapshot.denials[0]?.billed).toBe(150);
  });
  it("uses the 34-claim / $7,290 no-payer-response snapshot, 10-encounter NCCI action #3, CO-11 summary, and CIGNA casing consistently without altering scores", () => {
    const withSnapshot: ReportPayload = {
      ...latest,
      no_payer_response: {
        as_of: "2026-11-30",
        claims: 34,
        billed: 7290,
        rejected_open: 11,
        by_payer: [
          { payer: "MEDICARE PART B NORIDIAN JF", claims: 8, billed: 1730, follow_up_days: 30 },
          { payer: "MERCY CARE AHCCCS", claims: 7, billed: 1540, follow_up_days: 45 },
          { payer: "AETNA", claims: 5, billed: 1045, follow_up_days: 30 },
          { payer: "BLUE CROSS BLUE SHIELD OF ARIZONA", claims: 5, billed: 1010, follow_up_days: 30 },
          { payer: "UNITEDHEALTHCARE", claims: 4, billed: 725, follow_up_days: 30 },
          { payer: "HUMANA MEDICARE ADVANTAGE", claims: 3, billed: 815, follow_up_days: 30 },
          { payer: "Cigna", claims: 2, billed: 425, follow_up_days: 30 },
        ],
      },
    };
    const baseScore = practiceScore(latest);
    const score = practiceScore(withSnapshot);
    expect(score.total).toBe(baseScore.total);
    expect(score.categories.map((c) => [c.key, c.score])).toEqual(baseScore.categories.map((c) => [c.key, c.score]));

    const chargeCat = score.categories.find((c) => c.key === "charge");
    expect(chargeCat?.evidence).toContain("34 claims / $7,290 across 7 payers, rejected-open excluded");
    expect(chargeCat?.evidence).not.toContain("MEDICARE PART B NORIDIAN JF: 11 claims");
    expect(chargeCat?.evidence).not.toContain("AETNA: 6 claims");

    const codingCat = score.categories.find((c) => c.key === "coding");
    expect(codingCat?.evidence).toContain("12 lines");
    expect(codingCat?.evidence).toContain("largest 99213 with F41.1 (3 claims)");

    const clinicalGap = teamGaps(withSnapshot).find((g) => g.team === "clinical");
    expect(clinicalGap?.evidence[0]).toContain("12 lines");
    expect(clinicalGap?.evidence[0]).toContain("largest 99213 with F41.1 (3 claims)");

    const actions = roleActions(withSnapshot);
    expect(actions.billing[1]?.detail).toContain("34 claims / $7,290 across 7 payers, rejected-open excluded");
    expect(actions.billing.map((a) => a.detail).join(" ")).not.toContain("MEDICARE PART B NORIDIAN JF: 11 claims");
    expect(actions.manager[2]?.detail).toBe("96127 + G0439: 10 encounters (never allowed together)");
    const managerCo11 = actions.manager.find((a) => a.detail.includes("CO-11"));
    expect(managerCo11?.detail).toContain("12 lines");
    expect(managerCo11?.detail).toContain("largest 99213 with F41.1 (3 claims)");

    const rcm = buildRcmReport(withSnapshot);
    const serializedRcm = JSON.stringify(rcm);
    expect(serializedRcm).not.toContain("MEDICARE PART B NORIDIAN JF: 11 claims");
    expect(serializedRcm).not.toContain("AETNA: 6 claims ($1120.00)");
    const hygieneRows = rcm.pages
      .filter((pg) => pg.nav === "Audit criteria")
      .flatMap((pg) => pg.blocks)
      .filter((b) => b.kind === "row" && b.cells?.[0] === "Claim hygiene");
    expect(hygieneRows).toHaveLength(1);
    for (const row of hygieneRows) {
      expect(row.cells?.[2]).toContain("34 claims / $7,290 across 7 payers, rejected-open excluded");
      expect(row.cells?.[2]).not.toContain("AETNA: 6 claims");
    }
    const complianceText = rcm.pages.filter((pg) => pg.nav === "Compliance").flatMap((pg) => pg.blocks).map((b) => [b.value ?? "", ...(b.cells ?? [])].join(" ")).join(" ");
    expect(complianceText).toContain("96127 + G0439: 10 encounters (never allowed together)");

    const rcmHtml = renderToStaticMarkup(<RcmReport report={rcm} />);
    expect(rcmHtml).toContain("CIGNA");
    expect(rcmHtml).not.toMatch(/\bCigna\b/);
    const viewHtml = renderToStaticMarkup(<ReportView p={withSnapshot} readOnly liveData={false} />);
    expect(viewHtml).toContain("CIGNA");
    expect(viewHtml).not.toMatch(/\bCigna\b/);
  });
});