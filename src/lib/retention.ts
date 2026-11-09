/** Missing configuration is not evidence that the approved policy is already deployed. */
export const RETENTION_DAYS = 90;
export function configuredRetentionDays(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}
