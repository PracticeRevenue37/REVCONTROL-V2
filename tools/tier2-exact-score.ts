import type { z } from "zod";
import type { chartOutputSchema } from "../src/lib/ai-output";

export type ExactExpected = {
  em: { supported_code: string | null; variance: string };
  procedures: { billed_cpt: string; supported_cpt: string; units_supported: number | null }[];
  modifier_25?: { supported: boolean };
  undercoded_em: boolean;
  unsupported_mod25: boolean;
};
export type ExactReview = z.infer<typeof chartOutputSchema>;

export function exactScore(expected: ExactExpected, review: ExactReview | null) {
  const procedures = expected.procedures.map((p, index) => {
    const matches = review?.procedure_review.filter((r) => r.billed_cpt === p.billed_cpt) ?? [];
    // Repeated CPTs are matched in billed order, never reused for another expected line.
    const occurrence = expected.procedures.slice(0, index)
      .filter((previous) => previous.billed_cpt === p.billed_cpt).length;
    const got = matches[occurrence];
    return { ...p, returned_cpt: got?.supported_cpt ?? null,
      returned_units: got?.units_supported ?? null,
      correct: !!got && got.supported_cpt === p.supported_cpt && (p.units_supported === null
        // v2.1 key: unstated counts are correct only when no units are supported; any invented count misses.
        ? got.units_supported === null || got.units_supported === 0
        : got.units_supported === p.units_supported) };
  });
  const modifier = review?.modifier_review.filter((m) => m.modifier === "25") ?? [];
  return {
    em_correct: !!review?.em_review && (expected.em.supported_code === null
      ? review.em_review.variance === "unsupported"
      : review.em_review.supported_code === expected.em.supported_code),
    procedures,
    modifier_correct: expected.modifier_25 === undefined ? null
      : modifier.length > 0 && modifier.every((m) => m.supported === expected.modifier_25?.supported),
    expected_flags: {
      overcoded_em: ["overcode", "unsupported"].includes(expected.em.variance),
      undercoded_em: expected.undercoded_em,
      unsupported_mod25: expected.unsupported_mod25,
    },
    returned_flags: review ? {
      overcoded_em: ["overcode", "unsupported"].includes(review.em_review?.variance ?? ""),
      undercoded_em: review.em_review?.variance === "undercode",
      unsupported_mod25: modifier.some((m) => !m.supported),
    } : null,
  };
}