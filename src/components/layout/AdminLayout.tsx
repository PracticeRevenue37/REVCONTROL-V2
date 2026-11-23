import { useEffect } from "react";
import { Outlet } from "@/lib/router-compat";
import {
  Building2,
  LifeBuoy,
  ClipboardCheck,
  CopyCheck,
  Database,
  FileText,
  FileSignature,
  Gauge,
  Gavel,
  HandCoins,
  History,
  ListChecks,
  Network,
  PanelsTopLeft,
  Plug,
  MessageSquareCode,
  ScrollText,
  SlidersHorizontal,
  Tags,
  UserX,
  Users,
} from "lucide-react";
import { useAuth, type Role } from "@/lib/auth";
import { CODER_WORK_PATHS } from "@/lib/auth-roles";
import { dropTagsForPrivateArea } from "@/lib/tracking";
import { DashboardWorkspace, type WorkspaceItem } from "./DashboardWorkspace";
import { TourProvider } from "@/components/tour/TourProvider";
import { ENTERPRISE_AVAILABLE } from "@/lib/enterprise";

const NAV: [string, string, typeof Gauge, Role[]][] = [
  ["/admin", "Dashboard", Gauge, ["admin", "sales"]],
  ["/admin/orgs", "Organizations", Building2, ["admin", "sales"]],
  ["/admin/support", "Support inbox", LifeBuoy, ["admin"]],
  ["/admin/recovery", "Recovery totals", HandCoins, ["admin", "sales"]],
  [CODER_WORK_PATHS[0], "QA queue", ClipboardCheck, ["admin", "coder"]],
  [CODER_WORK_PATHS[1], "Appeals", Gavel, ["admin", "coder"]],
  [CODER_WORK_PATHS[2], "Claim scrubber", ListChecks, ["admin", "coder"]],
  ["/admin/contracts", "Payer contracts", FileSignature, ["admin"]],
  ["/admin/exclusions", "Review queue", UserX, ["admin"]],
  ["/admin/reference", "Reference data", Database, ["admin"]],
  ["/admin/connections", "Data connections", Plug, ["admin"]],
  ["/admin/provider-duplicates", "Duplicate providers", CopyCheck, ["admin"]],
  ["/admin/repeat-audits", "Repeat free audits", History, ["admin"]],
  ["/admin/plans", "Plans & limits", Tags, ["admin"]],
  ["/admin/settings", "Settings", SlidersHorizontal, ["admin"]],
  ["/admin/prompts", "Prompt versions", MessageSquareCode, ["admin"]],
  ["/admin/users", "Users", Users, ["admin"]],
  ["/admin/enterprise", "Groups & partners", Network, ["admin"]],
  ["/admin/product", "Product operations", PanelsTopLeft, ["admin"]],
  ["/admin/audit-log", "Audit log", ScrollText, ["admin"]],
];

export function AdminLayout() {
  const { ctx } = useAuth();
  useEffect(() => {
    dropTagsForPrivateArea();
  }, []);
  const items: WorkspaceItem[] = NAV.filter(([to, , , roles]) => ctx && roles.includes(ctx.role) && (to !== "/admin/enterprise" || ENTERPRISE_AVAILABLE)).map(
    ([to, label, icon]) => ({
      to,
      label,
      icon,
      group: ["/admin", "/admin/orgs", "/admin/support", "/admin/recovery"].includes(to)
        ? "Operations"
        : [
              "/admin/qa",
              "/admin/appeals",
              "/admin/exclusions",
              "/admin/claims",
              "/admin/provider-duplicates",
              "/admin/repeat-audits",
            ].includes(to)
          ? "Review"
          : [
                "/admin/contracts",
                "/admin/reference",
                "/admin/connections",
                "/admin/audit-log",
              ].includes(to)
            ? "Data"
            : "Settings",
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
