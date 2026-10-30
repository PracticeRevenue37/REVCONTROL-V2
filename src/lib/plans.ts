// Which practice features each plan includes. Shared by the portal menu, page gate, unlock page and admin plan switch.
// Server/database enforcement mirrors PAID_PATHS in plan_pre_request (migration 0091) and the service guard.
export type Plan = "free" | "monitoring";

export const FREE_FEATURES = [
  "Dashboard", "Upload center", "Practice setup and workflow questions", "Business Associate Agreement",
  "Tier 1 audit report and PDF", "Practice score", "Data quality", "Audit Guide", "Settings", "Help & support",
];

export const PAID_FEATURES: { path: string; label: string; pitch: string }[] = [
  { path: "/app/appeals", label: "Appeals", pitch: "Ready-made appeal letters for recoverable denials" },
  { path: "/app/recovery", label: "Recovery and ROI report", pitch: "Track what payers pay back and your return" },
  { path: "/app/trends", label: "Trends", pitch: "Twelve-month charts for denials, A/R and collections" },
  { path: "/app/alerts", label: "Alerts", pitch: "Early warning when a payer or code starts slipping" },
  { path: "/app/claims", label: "Claim scrubber", pitch: "Catch claim errors before you submit" },
  { path: "/app/contracts", label: "Payer contracts", pitch: "Check every payment against your contracted rate" },
];
/** Extra Monitoring items that live inside other pages. */
export const PAID_EXTRAS = ["Monthly audits", "Settings → Connections (automatic data feeds)"];

export const isPaidPath = (path: string) => PAID_FEATURES.some((f) => path === f.path || path.startsWith(`${f.path}/`));

/** Staff always see everything; practices need the Monitoring plan. */
export const hasPaidAccess = (ctx: { role?: string | null; plan?: string | null } | null | undefined) =>
  !!ctx && (["admin", "coder", "sales"].includes(ctx.role ?? "") || ctx.plan === "monitoring");
