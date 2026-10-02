import type { RcmAuditReport, RcmBlock } from "./demoHearingReport";

/** Fictional guideline review + payer A/R pages inserted before the appendix of the demo report. */
const table = (headers: string[], rows: string[][]): RcmBlock[] => [{ kind: "columns", cells: headers }, ...rows.map((cells) => ({ kind: "row", cells }))];

const GUIDELINE_PAGE = {
  nav: "Guideline review", eyebrow: "GUIDELINE REVIEW", title: "Payer and CMS rules we checked",
  blocks: [
    { kind: "text", value: "Each rule below was compared with the claims you supplied. **Verdict** tells you whether the practice is meeting it today." },
    ...table(["Source", "Rule", "What we found", "Audit verdict"], [
      ["CMS (Medicare)", "NCCI edits: procedure pairs billed together need a valid modifier", "6 claims billed hearing test pairs without modifier 59 / XU", "At risk"],
      ["CMS (Medicare)", "Timely filing: 12 months from date of service", "All supplied Medicare claims filed inside the limit", "Meeting rule"],
      ["CMS (Medicare)", "LCD medical necessity: diagnosis must support the test", "3 audiology tests linked to a non-covered diagnosis", "High"],
      ["State Medicaid", "Prior authorization for hearing aids and fittings", "2 fittings billed with no authorization number", "High"],
      ["State Medicaid", "Timely filing: 180 days", "4 claims are past 150 days and still open", "At risk"],
      ["Anthem (BCBS)", "Frequency cap: one comprehensive audiogram per 12 months", "1 repeat audiogram inside 12 months", "Medium"],
      ["Anthem (BCBS)", "Timely filing: 90 days in network", "Pending-chart claims risk passing the limit", "Critical"],
      ["BCBS FEP", "Medical records requested before payment", "Records not sent on most pending FEP claims", "Critical"],
    ]),
    { kind: "callout", tone: "flag", value: "Rules change", detail: "Filing limits and caps differ by contract. Confirm against your current payer agreements." },
  ] as RcmBlock[],
};

const PAYER_AR_PAGE = {
  nav: "A/R by payer", eyebrow: "A/R BY PAYER", title: "Open balances by payer and age",
  blocks: [
    { kind: "text", value: "Open insurance balances grouped by payer. Older buckets are harder to collect." },
    ...table(["Payer", "0–30 days ($)", "31–60 days ($)", "61–90 days ($)", "Over 90 days ($)", "Filing limit"], [
      ["BCBS / Anthem", "18,420", "22,310", "41,880", "132,729", "90 days"],
      ["BCBS FEP", "4,210", "6,050", "9,400", "21,300", "1 year"],
      ["Medicare", "12,880", "5,120", "2,040", "1,310", "12 months"],
      ["State Medicaid", "3,900", "2,650", "1,980", "3,420", "180 days"],
      ["Commercial (other)", "7,340", "3,210", "1,560", "2,890", "Varies"],
    ]),
  ] as RcmBlock[],
};

export function withExtraPages(report: RcmAuditReport): RcmAuditReport {
  if (report.pages.some((p) => p.nav === "Guideline review")) return report;
  const at = report.pages.findIndex((p) => p.nav === "Appendix");
  const idx = at === -1 ? report.pages.length : at;
  const pages = [...report.pages.slice(0, idx), { number: 0, ...GUIDELINE_PAGE }, { number: 0, ...PAYER_AR_PAGE }, ...report.pages.slice(idx)]
    .map((p, i) => ({ ...p, number: i + 1 }));
  return { ...report, pages };
}

/** Hide patient names and account numbers so a PDF never exposes PHI. */
export function maskName(v: string) { return v.split(/([\s,]+)/).map((w) => /^[A-Za-z]/.test(w) ? `${w[0]}***` : w).join(""); }
export function maskAcct(v: string) { const d = v.replace(/\s/g, ""); return d.length <= 4 ? "****" : `ACCT****${d.slice(-4)}`; }
