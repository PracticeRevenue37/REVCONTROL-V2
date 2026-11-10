export type ReferenceReloadOutcome = {
  status: string;
  started_at: string;
  finished_at: string | null;
  error_code: string | null;
};

/** Scheduler acknowledgement is not evidence of an activated reference list. */
export function terminalReloadEvents(rows: ReferenceReloadOutcome[]) {
  return rows
    .filter((row) => ["done", "complete", "failed"].includes(row.status))
    .map((row) => ({
      at: row.finished_at ?? row.started_at,
      ok: row.status !== "failed",
      ...(!row.error_code
        ? {}
        : { code: /^LEIE_[A-Z_]+$/.test(row.error_code) ? row.error_code : "OPERATION_FAILED" }),
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
