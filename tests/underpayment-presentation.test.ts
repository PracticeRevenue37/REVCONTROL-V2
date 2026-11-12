import { expect, it } from "vitest";
import { buildRcmReport, type AppealRow } from "@/lib/report-to-rcm";
import { underpaymentCsvRow, underpaymentMoney } from "@/lib/underpayment-presentation";
import type { ReportPayload } from "@/types";

const examples = [
  { cpt: "99205", paid: 176, allowed: 220, expected: 236.81, variance: 16.81 },
  { cpt: "99215", paid: 144, allowed: 180, expected: 192.39, variance: 12.39 },
];

it.each(examples)(
  "preserves every original source amount for CPT $cpt in export and appendix",
  (example) => {
    const row = {
      claim_number: "SYNTHETIC",
      dos: null,
      modifiers: null,
      payer: "Synthetic payer",
      billed: 400,
      denial_category: null,
      appeal_deadline: null,
      ...example,
    } satisfies AppealRow;
    const original = structuredClone(row);
    const csv = underpaymentCsvRow(row);
    expect([csv.Paid, csv["Actual allowed"], csv["Expected allowed"], csv.Variance]).toEqual([
      example.paid,
      example.allowed,
      example.expected,
      example.variance,
    ]);
    expect(csv.billed).toBe(400);
    const payload = {
      meta: { practice: "Synthetic Practice", specialty: "Dermatology", tier: 1 },
      headline: {},
      findings: [],
      checks: [],
    } as unknown as ReportPayload;
    const report = buildRcmReport(payload, { underpayments: [row], denials: [] });
    const values = report.pages
      .find((p) => p.title.startsWith("B."))
      ?.blocks.find((b) => b.kind === "row")?.cells;
    expect(values?.slice(-4)).toEqual(
      [example.paid, example.allowed, example.expected, example.variance].map(underpaymentMoney),
    );
    expect(row).toEqual(original);
  },
);

it("uses recorded allowance, never a paid divided by eighty percent inference", () => {
  const row = underpaymentCsvRow({
    paid: 100,
    allowed: 160,
    expected: 180,
    variance: 20,
    extra: "retained",
  });
  expect(row["Actual allowed"]).toBe(160);
  expect(row.extra).toBe("retained");
  expect(
    underpaymentCsvRow({ paid: 100, allowed: null, expected: 180, variance: null })[
      "Actual allowed"
    ],
  ).toBeNull();
  expect(underpaymentMoney(null)).toBe("-");
});

it("retains cents that whole-dollar rounding would hide", () => {
  const row = underpaymentCsvRow({ paid: 90, allowed: 100.49, expected: 110.51, variance: 10.02 });
  expect(row.Variance).toBe(10.02);
  expect(underpaymentMoney(row["Actual allowed"] as number)).toBe("$100.49");
  expect(underpaymentMoney(row["Expected allowed"] as number)).toBe("$110.51");
  expect(underpaymentMoney(row.Variance as number)).toBe("$10.02");
});

it("keeps all export rows in their original order, including those outside the top twenty-five", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    cpt: String(i),
    paid: i,
    allowed: i + 2,
    expected: i + 5,
    variance: 3,
  }));
  const original = structuredClone(rows);
  expect(rows.map(underpaymentCsvRow).map((r) => r.cpt)).toEqual(rows.map((r) => r.cpt));
  expect(rows).toEqual(original);
});
