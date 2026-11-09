/** Lead pipeline totals leave Test practices out unless explicitly included (same default as Recovery totals). */
export function pipelineTotal<T extends { headline_usd: number | null; is_test?: boolean | null }>(
  rows: T[],
  includeTest: boolean,
) {
  const counted = includeTest ? rows : rows.filter((r) => !r.is_test);
  return {
    leads: counted.length,
    total: counted.reduce((t, r) => t + Number(r.headline_usd ?? 0), 0),
  };
}
