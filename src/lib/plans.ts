// Which practice features each plan includes. Shared by the portal menu, page gate, unlock card, pricing page and admin.
// The server is the source of truth (plan_features + plan_pre_request + service guard); defaults here mirror it.
// The portal menu follows the admin grid (plan_features) once loaded; these defaults apply until then.
export type Plan = "free" | "essentials" | "complete";
export const PLAN_LABEL: Record<Plan, string> = {
  free: "Free Audit",
  essentials: "Essentials",
  complete: "Complete",
};

export const FREE_FEATURES = [
  "One Tier 1 audit per 12 months",
  "Revenue opportunity, area totals and data quality score",
  "Top 3 findings in full",
  "Compliance risks always in full",
  "1 user",
  "Audit Guide chat (daily limit)",
  "Help & support",
];
export const ESSENTIALS_EXTRAS = [
  "Full report details, claim-level appendix, CSV/PDF exports",
  "90-day re-audit",
  "Claim scrubber (monthly limit)",
  "Monthly OIG/SAM staff screening",
  "Up to 3 users",
];
export const COMPLETE_EXTRAS = [
  "Monthly monitoring with trends and alerts",
  "Claims tracking with recovered vs fee view",
  "Payer contracts and underpayment detection",
  "Tier 2 chart review (charts per quarter)",
  "Provider scorecards and education log",
  "Automatic data connections",
  "Annual compliance report (coming soon)",
  "Unlimited users, priority support",
];

export const PAID_FEATURES: {
  path: string;
  label: string;
  pitch: string;
  plan: Exclude<Plan, "free">;
}[] = [
  {
    path: "/app/appeals",
    label: "Appeals",
    pitch: "Ready-made appeal letters for recoverable denials",
    plan: "essentials",
  },
  {
    path: "/app/claims",
    label: "Claim scrubber",
    pitch: "Catch claim errors before you submit",
    plan: "essentials",
  },
  {
    path: "/app/recovery",
    label: "Recovery and ROI report",
    pitch: "Track what payers pay back and your return",
    plan: "complete",
  },
  {
    path: "/app/trends",
    label: "Trends",
    pitch: "Twelve-month charts for denials, A/R and collections",
    plan: "complete",
  },
  {
    path: "/app/alerts",
    label: "Alerts",
    pitch: "Early warning when a payer or code starts slipping",
    plan: "complete",
  },
  {
    path: "/app/contracts",
    label: "Payer contracts",
    pitch: "Check every payment against your contracted rate",
    plan: "complete",
  },
];
/** Extra Complete items that live inside other pages. */
export const PAID_EXTRAS = ["Monthly audits", "Settings → Connections (automatic data feeds)"];

/** Old "monitoring" practices count as Complete. */
export const planOf = (p?: string | null): Plan =>
  p === "monitoring" || p === "complete" ? "complete" : p === "essentials" ? "essentials" : "free";
const RANK: Record<Plan, number> = { free: 0, essentials: 1, complete: 2 };
const isStaff = (ctx: { role?: string | null }) =>
  ["admin", "coder", "sales"].includes(ctx.role ?? "");

export const canonicalPlanPath = (path: string) => path.replace(/^\/app\/claims-recovery(?=\/|$)/, "/app/recovery");
export const featureFor = (path: string) =>
  PAID_FEATURES.find((f) => canonicalPlanPath(path) === f.path || canonicalPlanPath(path).startsWith(`${f.path}/`));
export const isPaidPath = (path: string) => !!featureFor(path);

/** Admin feature grid (plan_features rows). */
export type PlanGrid = { feature_key: string; in_essentials: boolean; in_complete: boolean }[];
const FEATURE_KEY: Record<string, string> = {
  "/app/appeals": "appeals",
  "/app/claims": "claim_scrubber",
  "/app/recovery": "recovery",
  "/app/trends": "monitoring",
  "/app/alerts": "monitoring",
  "/app/contracts": "contracts",
};
/** Lowest plan that opens a page: the admin grid when loaded, else the defaults above; null = no practice plan (staff only). */
export const planNeeded = (
  path: string,
  grid?: PlanGrid | null,
): Exclude<Plan, "free"> | null | undefined => {
  const f = featureFor(path);
  if (!f) return undefined;
  const g = grid?.find((x) => x.feature_key === FEATURE_KEY[f.path]);
  return !g ? f.plan : g.in_essentials ? "essentials" : g.in_complete ? "complete" : null;
};

type Ctx = { role?: string | null; plan?: string | null } | null | undefined;
/** Staff always pass; practices need the feature's plan or higher. */
export const canOpen = (ctx: Ctx, path: string, grid?: PlanGrid | null) => {
  const need = planNeeded(path, grid);
  if (need === undefined) return true;
  return !!ctx && (isStaff(ctx) || (need !== null && RANK[planOf(ctx.plan)] >= RANK[need]));
};
/** Complete-level access (monitoring, connections). */
export const hasPaidAccess = (ctx: Ctx) =>
  !!ctx && (isStaff(ctx) || planOf(ctx.plan) === "complete");
