/** Presentation bands mirror the existing overall score's 60/85 cutoffs on a ten-point scale. */
export function scoreDisplayBand(score: number | null) {
  return score === null ? "no_data" : score >= 8.5 ? "on_target" : score >= 6 ? "watch" : "critical";
}