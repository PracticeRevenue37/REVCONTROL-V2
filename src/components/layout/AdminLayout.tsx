import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "@/lib/router-compat";
import { Building2, LifeBuoy, ClipboardCheck, Database, FileText, Gauge, LogOut, Menu, MessageSquareCode, ScrollText, SlidersHorizontal, UserX, Users, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Brand } from "./Brand";
import { useAuth, type Role } from "@/lib/auth";
import { dropTagsForPrivateArea } from "@/lib/tracking";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "@/components/ui";
import { TourProvider } from "@/components/tour/TourProvider";

const NAV: [string, string, typeof Gauge, Role[]][] = [
  ["/admin", "Dashboard", Gauge, ["admin", "sales", "coder"]],
  ["/admin/orgs", "Organizations", Building2, ["admin", "sales", "coder"]],
  ["/admin/support", "Support inbox", LifeBuoy, ["admin", "sales"]],
  ["/admin/qa", "QA queue", ClipboardCheck, ["admin", "coder"]],
  ["/admin/exclusions", "Exclusion review", UserX, ["admin"]],
  ["/admin/reference", "Reference data", Database, ["admin"]],
  ["/admin/settings", "Settings", SlidersHorizontal, ["admin"]],
  ["/admin/prompts", "Prompt versions", MessageSquareCode, ["admin"]],
  ["/admin/users", "Users", Users, ["admin"]],
  ["/admin/audit-log", "Audit log", ScrollText, ["admin"]],
];

export function AdminLayout() {
  const { ctx, signOut } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { dropTagsForPrivateArea(); }, []);
  const links = (
    <nav className="space-y-1">
      {NAV.filter(([, , , roles]) => ctx && roles.includes(ctx.role)).map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === "/admin"} onClick={() => setOpen(false)}
          title={label} aria-label={label}
          className={({ isActive }) => `admin-nav-link ${isActive ? "is-active" : ""}`}>
          <Icon className="h-4 w-4 shrink-0" /><span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
  return (
    <TourProvider>
    <div className={`admin-shell ${ctx?.role === "admin" ? "control-admin-shell" : ""} ${collapsed ? "admin-collapsed" : ""}`}>
      <aside className="admin-sidebar no-print"><div className="admin-sidebar-brand"><Brand to="/admin" /></div>{links}<div className="admin-sidebar-bottom"><Button variant="ghost" onClick={async () => { await signOut(); nav("/login"); }} title="Sign out" aria-label="Sign out"><LogOut className="h-4 w-4" /><span>Sign out</span></Button></div></aside>
      <div className="admin-content">
      <header className="admin-topbar no-print">
        <div className="flex items-center gap-3">
          <Button variant="ghost" className="lg:hidden !px-2" onClick={() => setOpen(!open)} aria-label="Open menu"><Menu className="h-5 w-5" /></Button>
          <Button variant="ghost" className="hidden lg:inline-flex !px-2" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}</Button>
          <span className="admin-role">Internal · {ctx?.role}</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <ThemeToggle />
          <NavLink to="/admin/account" className="flex items-center gap-2" title="My account" aria-label="My account"><span className="admin-avatar" aria-hidden="true">{ctx?.full_name?.slice(0, 1) ?? "U"}</span><span className="hidden md:inline">{ctx?.full_name}</span></NavLink>
        </div>
      </header>
        <div className={`fixed inset-0 z-40 lg:hidden no-print ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
          <div className={`admin-menu-backdrop absolute inset-0 transition-opacity ${open ? "opacity-100" : "opacity-0"}`} onClick={() => setOpen(false)} />
          <aside className={`admin-mobile-menu absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto p-4 transition-transform ${open ? "translate-x-0" : "-translate-x-full"}`} inert={!open}>
            <div className="mb-4 flex items-center justify-between"><Brand to="/admin" /><Button variant="ghost" onClick={() => setOpen(false)} aria-label="Close menu" className="!px-2"><X className="h-4 w-4" /></Button></div>{links}
            <Button variant="ghost" className="mt-6" onClick={async () => { await signOut(); nav("/login"); }}><LogOut className="h-4 w-4" />Sign out</Button>
          </aside>
        </div>
        <main className="admin-main audit-dashboard admin-dashboard"><Outlet /></main>
      <FooterNote />
      </div>
    </div>
    </TourProvider>
  );
}

function FooterNote() {
  return <p className="admin-footer no-print"><FileText className="mr-1 inline h-3 w-3" />Every PHI view, download and change is written to the audit log.</p>;
}
