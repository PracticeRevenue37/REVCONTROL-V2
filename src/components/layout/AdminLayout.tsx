import { useEffect } from "react";
import { Outlet } from "@/lib/router-compat";
import {
  Building2,
  LifeBuoy,
  ClipboardCheck,
  Database,
  FileText,
  Gauge,
  Gavel,
  HandCoins,
  Plug,
  MessageSquareCode,
  ScrollText,
  SlidersHorizontal,
  UserCog,
  UserX,
  Users,
} from "lucide-react";
import { useAuth, type Role } from "@/lib/auth";
import { dropTagsForPrivateArea } from "@/lib/tracking";
import { DashboardWorkspace, type WorkspaceItem } from "./DashboardWorkspace";
import { TourProvider } from "@/components/tour/TourProvider";

const NAV: [string, string, typeof Gauge, Role[]][] = [
  ["/admin", "Dashboard", Gauge, ["admin", "sales", "coder"]],
  ["/admin/orgs", "Organizations", Building2, ["admin", "sales", "coder"]],
  ["/admin/support", "Support inbox", LifeBuoy, ["admin"]],
  ["/admin/recovery", "Recovery totals", HandCoins, ["admin", "sales"]],
  ["/admin/qa", "QA queue", ClipboardCheck, ["admin", "coder"]],
  ["/admin/appeals", "Appeals", Gavel, ["admin", "coder"]],
  ["/admin/claims", "Claim scrubber", ClipboardCheck, ["admin", "coder"]],
  ["/admin/contracts", "Payer contracts", FileText, ["admin", "coder"]],
  ["/admin/exclusions", "Review queue", UserX, ["admin"]],
  ["/admin/reference", "Reference data", Database, ["admin"]],
  ["/admin/connections", "Data connections", Plug, ["admin"]],
  ["/admin/provider-duplicates", "Duplicate providers", UserCog, ["admin"]],
  ["/admin/repeat-audits", "Repeat free audits", UserX, ["admin"]],
  ["/admin/plans", "Plans & limits", SlidersHorizontal, ["admin"]],
  ["/admin/settings", "Settings", SlidersHorizontal, ["admin"]],
  ["/admin/prompts", "Prompt versions", MessageSquareCode, ["admin"]],
  ["/admin/users", "Users", Users, ["admin"]],
  ["/admin/enterprise", "Groups & partners", Building2, ["admin"]],
  ["/admin/product", "Product operations", SlidersHorizontal, ["admin"]],
  ["/admin/audit-log", "Audit log", ScrollText, ["admin"]],
];

export function AdminLayout() {
  const { ctx } = useAuth();
  useEffect(() => {
    dropTagsForPrivateArea();
  }, []);
  const items: WorkspaceItem[] = NAV.filter(([, , , roles]) => ctx && roles.includes(ctx.role)).map(
    ([to, label, icon]) => ({
      to,
      label,
      icon,
      group: ["/admin", "/admin/orgs", "/admin/support", "/admin/recovery"].includes(to)
        ? "Overview"
        : [
              "/admin/qa",
              "/admin/appeals",
              "/admin/exclusions",
              "/admin/reference",
              "/admin/provider-duplicates",
              "/admin/repeat-audits",
            ].includes(to)
          ? "Audit management"
          : "Administration",
    }),
  );
  return (
    <TourProvider>
      <DashboardWorkspace area="staff" items={items} footer={<FooterNote />}>
        <Outlet />
      </DashboardWorkspace>
    </TourProvider>
  );
}

function FooterNote() {
  return (
    <p className="admin-footer no-print">
      <FileText className="mr-1 inline h-3 w-3" />
      Every PHI view, download and change is written to the audit log.
    </p>
  );
}
