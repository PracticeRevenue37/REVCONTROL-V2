// A check past its limit: the queue stops it after 5 minutes (swept at 6) and alerts admins on the
// first timeout/failure (audit_alert_engine_problem), so the screen may then say the team was notified.
export const CHECK_OVERDUE_MS = 6 * 60 * 1000;

type ProgressJob = { status: string; started_at: string | null; attempts?: number | null };

export function checkOverdue(jobs: ProgressJob[], now = Date.now()): boolean {
  return jobs.some(
    (j) =>
      j.status === "failed" ||
      (j.status !== "done" && j.status !== "skipped" && (j.attempts ?? 0) > 1) ||
      (j.status === "running" &&
        !!j.started_at &&
        now - Date.parse(j.started_at) > CHECK_OVERDUE_MS),
  );
}
