import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import savedJson from "./fixtures/az-family-report-saved-17926b91.json";
import type { ReportPayload } from "@/types";
import { practiceScore, roleActions, teamGaps } from "@/lib/insights";
import { buildRcmReport } from "@/lib/report-to-rcm";
import { ReportView } from "@/components/report/ReportView";
import { RcmReport } from "@/components/report-rcm/Report";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ctx: null }) }));
vi.mock("@/lib/hooks", () => ({ useAsync: () => ({ loading: false, data: [], error: null }) }));
vi.mock("@/lib/router-compat", () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>, useNavigate: () => vi.fn() }));

// Exact saved payload of the published synthetic Az Family Health report (version 1, run 5ce2049a).
const saved = savedJson as unknown as ReportPayload;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const OLD = [
  /BLUE CROSS BLUE SHIELD OF ARIZONA: 6 claims/i,
  /AETNA: 6 claims/i,
  /MEDICARE[^:;]*: 11 claims/i,
  /with no payer response/i,
  /96127 billed with G0439/i,
  /CO-11: 99213 billed with R73\.03/i,
  /billed with [A-Z0-9.]+ on \d+ claims/i,
  /\bCigna\b/,
];

describe("saved Az Family Health report renders consistently on every path", () => {
  const rcm = buildRcmReport(saved);
  const outputs: Record<string, string> = {
    web: text(renderToStaticMarkup(<ReportView p={saved} readOnly liveData={false} />)),
    printHtml: text(renderToStaticMarkup(<RcmReport report={rcm} />)),
    pdfInput: JSON.stringify(rcm),
    scorecard: JSON.stringify(practiceScore(saved)),
    actions: JSON.stringify(roleActions(saved)),
    gaps: JSON.stringify(teamGaps(saved)),
  };
  it.each(Object.keys(outputs))("%s has none of the old strings", (name) => {
    for (const re of OLD) expect(outputs[name], `${name} ${re}`).not.toMatch(re);
  });
  it("uses the saved snapshot figures and grouped wording", () => {
    expect(saved.no_payer_response?.claims).toBe(34);
    expect(saved.no_payer_response?.billed).toBe(7290);
    const npr = "No payer response: 34 claims / $7,290 across 7 payers, rejected-open excluded";
    const ncci = "96127 + G0439: 10 encounters (never allowed together)";
    const co11 = "CO-11: 12 lines, largest 99213 with F41.1 (3 claims)";
    const score = practiceScore(saved).categories;
    expect(score.find((c) => c.key === "charge")?.evidence).toContain(npr);
    expect(score.find((c) => c.key === "coding")?.evidence).toContain(co11);
    const a = roleActions(saved);
    expect(a.billing.some((x) => x.detail.includes(npr) || x.title.includes(npr))).toBe(true);
    expect(a.manager[2]?.detail).toBe(ncci);
    expect(JSON.stringify(a.manager)).toContain(co11);
    expect(JSON.stringify(teamGaps(saved))).toContain(co11);
    for (const name of ["web", "printHtml"]) {
      expect(outputs[name]).toContain(npr);
      expect(outputs[name]).toContain(ncci);
      expect(outputs[name]).toContain(co11);
      expect(outputs[name]).toContain("CIGNA");
    }
  });
  it("leaves saved engine figures unchanged", () => {
    expect(saved.headline.usd).toBe(12747.33);
    expect(saved.underpayments.period_usd).toBe(0);
  });
});
