import type { z } from "zod";
import type { chartOutputSchema } from "../src/lib/ai-output";
import { score, passes } from "./ai_regression_score";

export type TwentyExpected = {
  supported_em: string | null;
  billed_em: string | null;
  billed_lines: { cpt: string; units: number }[];
  modifier_25_expected: boolean;
};
export type TwentyReview = z.infer<typeof chartOutputSchema>;
export function twentyMetrics(rows: { expected: TwentyExpected; review: TwentyReview | null }[]) {
  const metrics = score(
    rows.map(({ expected, review }) => ({
      expected: {
        em: expected.supported_em,
        procedures: expected.billed_lines.filter((l) => !/^992\d\d$/.test(l.cpt)).map((l) => l.cpt),
      },
      billedEm: expected.billed_em,
      review,
    })),
  );
  const procedureUnits = rows.flatMap(({ expected, review }) =>
    expected.billed_lines
      .filter((l) => !/^992\d\d$/.test(l.cpt))
      .map((line) => ({
        correct: !!review?.procedure_review.some(
          (p) =>
            p.billed_cpt === line.cpt &&
            p.supported_cpt === line.cpt &&
            p.units_supported === line.units &&
            p.variance === "match",
        ),
      })),
  );
  const unitsCorrect = procedureUnits.filter((p) => p.correct).length;
  const unitsPct = procedureUnits.length ? (unitsCorrect * 100) / procedureUnits.length : 0;
  return {
    ...metrics,
    procedure_units_correct: unitsCorrect,
    procedure_units_total: procedureUnits.length,
    procedure_units_pct: unitsPct,
    passed:
      rows.length === 20 && passes(metrics, { em_pct: 90, procedure_pct: 95 }) && unitsPct >= 95,
  };
}

export function resumeMatches(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}
