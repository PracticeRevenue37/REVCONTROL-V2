import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "@/lib/router-compat";
import {
  BellRing,
  LineChart as TrendIcon,
  ClipboardList,
  HandCoins,
  FileBarChart,
  FileSignature,
  Gauge,
  LifeBuoy,
  ListChecks,
  ListTodo,
  CreditCard,
  Megaphone,
  Network,
  Scale,
  Settings,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { canOpen, featureFor, planNeeded, PLAN_LABEL, type PlanGrid } from "@/lib/plans";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { invoke, rpc } from "@/lib/api";
import { ENTERPRISE_AVAILABLE, canOpenEnterprise, type EnterpriseAccount } from "@/lib/enterprise";
import { PageHeader } from "@/components/ui";
import { UnlockMore } from "@/components/practice/UnlockMore";
import { dropTagsForPrivateArea } from "@/lib/tracking";
import { TourProvider } from "@/components/tour/TourProvider";
import { AuditGuideLauncher } from "./AuditGuideLauncher";
import { MfaRecommendation } from "@/components/security/MfaRecommendation";
import { DashboardWorkspace, type WorkspaceItem } from "./DashboardWorkspace";
import { PortalBrand } from "@/components/enterprise/PortalBrand";
import { TestOrgBanner } from "@/components/ui/TestBadge";
import { toast } from "sonner";

const NAV: WorkspaceItem[] = [
  { to: "/app", label: "Dashboard", icon: Gauge, group: "Operations" },
  {
    to: "/app/audits",
    label: "Audits and reports",
    icon: FileBarChart,
    group: "Review",
    tour: "nav-audits",
  },
  { to: "/app/claims", label: "Claim scrubber", icon: ListChecks, group: "Review" },
  { to: "/app/recovery", label: "Claims", icon: HandCoins, group: "Operations" },
  { to: "/app/adjustments", label: "Adjustments", icon: Scale, group: "Operations" },
  { to: "/app/trends", label: "Trends", icon: TrendIcon, group: "Operations" },
  { to: "/app/alerts", label: "Alerts", icon: BellRing, group: "Operations" },
  { to: "/app/contracts", label: "Payer contracts", icon: FileSignature, group: "Data" },
  {
    to: "/app/upload",
    label: "Upload center",
    icon: UploadCloud,
    group: "Data",
    tour: "nav-upload",
  },
  { to: "/app/onboarding", label: "Practice setup", icon: ListTodo, group: "Data" },
  { to: "/app/questionnaire", label: "Workflow questions", icon: ClipboardList, group: "Data" },
  { to: "/app/support", label: "Help & support", icon: LifeBuoy, group: "Operations" },
  { to: "/app/whats-new", label: "What's new & feedback", icon: Megaphone, group: "Operations" },
  { to: "/app/billing", label: "Billing", icon: CreditCard, group: "Settings" },
  { to: "/app/settings", label: "Settings", icon: Settings, group: "Settings" },
  { to: "/app/enterprise", label: "Groups & partners", icon: Network, group: "Settings" },
];

const UNLOCK: WorkspaceItem = {
  to: "/app/unlock",
  label: "Unlock more",
  icon: Sparkles,
  group: "Operations",
};

export function PortalLayout() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const { ctx } = useAuth();
  const changes = useAsync(() => ctx?.org_id ? rpc<boolean>("changes_0186_enabled", { p_org: ctx.org_id }) : Promise.resolve(false), [ctx?.org_id]);
  useEffect(() => {
    if ((pathname === "/app/appeals" || pathname.startsWith("/app/appeals/")) && changes.data === false) {
      toast.info("Appeals are handled by your review team.");
      nav("/app", { replace: true });
    }
  }, [pathname, nav, changes.data]);
  useEffect(() => {
    dropTagsForPrivateArea();
  }, []);
  // Free practices: paid tabs hidden, one "Unlock more" item; opening a paid page shows the unlock page (data is also refused server-side).
  const grid = useAsync(
    async () =>
      ((await supabase.from("plan_features").select("feature_key,in_essentials,in_complete"))
        .data ?? null) as PlanGrid | null,
    [],
  );
  const enterprise = useAsync(
    () =>
      ENTERPRISE_AVAILABLE && ctx
        ? invoke<{ accounts: EnterpriseAccount[] }>("enterprise", { action: "overview" })
        : Promise.resolve({ accounts: [] }),
    [ctx?.user_id],
  );
  const adjustmentsFlag = useAsync(
    () =>
      ctx?.org_id
        ? rpc<boolean>("adjustments_log_enabled", { p_org: ctx.org_id })
        : Promise.resolve(false),
    [ctx?.org_id],
  );
  const navItems = changes.data === true ? [...NAV.map(i => i.to === "/app/recovery" ? { ...i, to: "/app/claims-recovery" } : i), { to: "/app/appeals", label: "Appeal letters", icon: FileSignature, group: "Review" }] : NAV;
  const available = navItems.filter(
    (i) =>
      (i.to !== "/app/enterprise" ||
        (ENTERPRISE_AVAILABLE && canOpenEnterprise(ctx?.role, enterprise.data?.accounts ?? []))) &&
      (i.to !== "/app/adjustments" || adjustmentsFlag.data === true),
  );
  const testLetters = (path: string) => changes.data === true && path === "/app/appeals";
  const open = available.filter((i) => testLetters(i.to) || canOpen(ctx, i.to, grid.data));
  const items = open.length === available.length ? open : [...open, UNLOCK];
  const lockedBy = testLetters(pathname) || canOpen(ctx, pathname, grid.data) ? null : featureFor(pathname);
  const need = lockedBy ? planNeeded(pathname, grid.data) : null;
  const needLabel = need ? PLAN_LABEL[need] : "a custom plan";
  return (
    <TourProvider>
      <PortalBrand />
      <DashboardWorkspace area="practice" items={items}>
        <TestOrgBanner />
        <MfaRecommendation />
        {pathname.startsWith("/app/appeals") && changes.data !== true ? null : lockedBy ? (
          <div>
            <PageHeader
              title={need ? `Unlock with ${needLabel}` : "Not on your plan"}
              subtitle={`${lockedBy.label} is part of ${needLabel}. Your data is kept — nothing is deleted.`}
            />
            <UnlockMore />
          </div>
        ) : (
          <Outlet />
        )}
      </DashboardWorkspace>
      {!pathname.startsWith("/app/assistant") && (
        <AuditGuideLauncher onOpen={() => nav("/app/assistant")} />
      )}
    </TourProvider>
  );
}
