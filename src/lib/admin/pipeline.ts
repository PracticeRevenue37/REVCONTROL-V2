/** Lead pipeline totals leave Test practices out unless explicitly included (same default as Recovery totals). */
export function visibleOrganizations<T extends { is_test?: boolean | null }>(rows: T[], includeTest: boolean): T[] {
  return includeTest ? rows : rows.filter((row) => !row.is_test);
}
export function pipelineTotal<T extends { headline_usd: number | null; is_test?: boolean | null }>(
  rows: T[],
  includeTest: boolean,
) {
  const counted = visibleOrganizations(rows, includeTest);
  return {
    leads: counted.length,
    total: counted.reduce((t, r) => t + Number(r.headline_usd ?? 0), 0),
  };
}
