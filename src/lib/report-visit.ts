/** The database deduplicates retries with the same visit ID; a new page visit gets a new ID. */
export function reportVisit(
  write: (reportId: string, visitId: string) => Promise<unknown>,
) {
  const visitId = crypto.randomUUID();
  const seen = new Set<string>();
  return async (reportId: string) => {
    if (seen.has(reportId)) return;
    seen.add(reportId);
    try {
      await write(reportId, visitId);
    } catch {
      seen.delete(reportId);
    }
  };
}