import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PDFDocument } from "pdf-lib";
import fullJson from "./fixtures/az-family-report-full.json";
import freeJson from "./fixtures/az-family-report-free.json";
import type { ReportPayload } from "@/types";
import { safeReport } from "@/lib/report-safe";
import { dataReviewed } from "@/lib/report-data-reviewed";
import { ReportView } from "@/components/report/ReportView";
import { buildRcmReport } from "@/lib/report-to-rcm";
import { renderReportPdf } from "@/backend/fns/report-pdf-renderer.server";
import { demoHearingReport, demoHearingFacts } from "@/data/demoHearingReport";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ctx: null }) }));
vi.mock("@/lib/hooks", () => ({ useAsync: () => ({ loading: false, data: [], error: null }) }));
vi.mock("@/lib/router-compat", () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>, useNavigate: () => vi.fn() }));

const full = fullJson as unknown as ReportPayload;
const free = freeJson as unknown as ReportPayload;

describe("Az Family Health Dec 1 published payload regression", () => {
  it("renders the owner's redacted Free payload without inventing hidden severities", () => {
    const before = structuredClone(free);
    expect(() => renderToStaticMarkup(<ReportView p={free} readOnly liveData={false} />)).not.toThrow();
    expect(safeReport(free).findings).toEqual(free.findings);
    expect(free).toEqual(before);
    expect(free.headline.usd).toBe(16301.38);
  });
  it("renders the full admin payload including absent Family medicine benchmarks", () => {
    expect(full.checks.find((c) => c.engine === "specialty")?.status).toBe("skipped");
    expect(full.coding.em[0]?.benchmark_pct).toBeNull();
    expect(() => renderToStaticMarkup(<ReportView p={full} readOnly liveData={false} />)).not.toThrow();
  });
  it("renders missing sections, null arrays and empty findings without mutating saved figures", () => {
    const missing = { ...full, revenue_cycle: null, coding: null, findings: null, scorecards: null,
      supplemental_audit: { rejections: null, patient_ar: null, adjustments: null } } as unknown as ReportPayload;
    expect(() => renderToStaticMarkup(<ReportView p={missing} readOnly liveData={false} />)).not.toThrow();
    expect(() => buildRcmReport(missing)).not.toThrow();
    expect(safeReport(missing).headline).toEqual(full.headline);
  });
  it("generates authorized-view PDF content from both saved payload shapes", async () => {
    for (const p of [free, full]) {
      const before = structuredClone(p);
      const bytes = await renderReportPdf(buildRcmReport(p));
      expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
      expect(p).toEqual(before);
    }
  }, 60000);
});

it("Harborlight recovery floor includes all three user-approved components", () => {
  expect(demoHearingFacts.paidNotPosted).toBe(13512);
  expect(Math.round(demoHearingFacts.unbilledTotal * 0.55)).toBe(30439);
  expect(Math.round(demoHearingFacts.pendingTotal * 0.12)).toBe(18888);
  expect(demoHearingFacts.recoverableLow).toBe(62839);
});

it("uses saved billed and insurance-paid totals, not current mutable claim rows", () => {
  expect(dataReviewed(full).billed).toBe(252315);
  expect(dataReviewed(full).paid).toBe(102189.95);
  expect(dataReviewed(free).paid).toBeNull();
  expect(dataReviewed(full).claims).toBeNull();
  const enriched = { ...full, data_reviewed: { claims: 1147, lines: 2022, billed: 252315, paid: 102189.95, denied_claims: 139, fully_denied: 110, partially_denied: 29 } };
  expect(dataReviewed(enriched)).toMatchObject({ claims: 1147, lines: 2022, denied_claims: 139, fully_denied: 110, partially_denied: 29 });
});