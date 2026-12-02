export const PRODUCT_FLAGS = [
  "report_history",
  "status_page",
  "release_notes",
  "feedback",
  "billing",
  "ai_connection_test",
  "chart_review_ai",
  "quick_wins",
  "recovery_autopilot",
  "overturn_rate_suggestions",
  "safe_file_archival",
  "canonical_recovery",
  "admin_failed_signins",
  "call_requests",
  "server_report_pdf",
  "education_log",
  "admin_alerts_extended",
  "adjustments_log",
  "supplemental_audit",
  "changes_0186",
] as const;
export const productFlagDefaultOn = (name: string) => name === "chart_review_ai";
export type ProductFlag = (typeof PRODUCT_FLAGS)[number];
export type FeatureFlag = {
  flag: string;
  enabled: boolean;
  rollout_percent: number;
  organization_allow_list: string[];
};
export type Incident = {
  id: string;
  component: string;
  note: string;
  status: "investigating" | "monitoring" | "resolved";
  created_at: string;
};
export type ReleaseNote = {
  id: string;
  version: string;
  title: string;
  body: string;
  published_at: string;
};
export function flagMatches(
  flag: FeatureFlag | null,
  orgId: string | null,
  bucket: number,
): boolean {
  if (!flag?.enabled) return false;
  if (orgId && flag.organization_allow_list.includes(orgId)) return true;
  return Number.isInteger(bucket) && bucket >= 0 && bucket < 100 && bucket < flag.rollout_percent;
}
export function versionLabel(version: number, count: number | null) {
  return `Version ${version}${count === null ? "" : ` – ${count} finding${count === 1 ? "" : "s"} updated`}`;
}
export function reportReadError(
  error: { code?: string } | null,
): "not_found" | "unavailable" | null {
  if (!error) return null;
  return ["PGRST116", "42501", "22P02"].includes(error.code ?? "") ? "not_found" : "unavailable";
}
export function reportIsCorrecting(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    value.status === "correcting"
  );
}
export const hasFailedCheck = (jobs: { status: string }[]) =>
  jobs.some((job) => job.status === "failed");
