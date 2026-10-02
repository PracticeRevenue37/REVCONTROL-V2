import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "@/lib/router-compat";
import { Building2, ClipboardCheck, Database, FileText, Gauge, LogOut, Menu, MessageSquareCode, ScrollText, SlidersHorizontal, UserX, Users } from "lucide-react";
import { Brand } from "./Brand";
import { useAuth, type Role } from "@/lib/auth";
import { dropTagsForPrivateArea } from "@/lib/tracking";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "@/components/ui";
import { TourProvider } from "@/components/tour/TourProvider";

const NAV: [string, string, typeof Gauge, Role[]][] = [
  ["/admin", "Dashboard", Gauge, ["admin", "sales", "coder"]],
  ["/admin/orgs", "Organizations", Building2, ["admin", "sales", "coder"]],
  ["/admin/qa", "QA queue", ClipboardCheck, ["admin", "coder"]],
  ["/admin/exclusions", "Exclusion review", UserX, ["admin"]],
  ["/admin/reference", "Reference data", Database, ["admin"]],
  ["/admin/settings", "Engine settings", SlidersHorizontal, ["admin"]],
  ["/admin/prompts", "Prompt versions", MessageSquareCode, ["admin"]],
  ["/admin/users", "Users", Users, ["admin"]],
  ["/admin/audit-log", "Audit log", ScrollText, ["admin"]],
];

export function AdminLayout() {
  const { ctx, signOut } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => { dropTagsForPrivateArea(); }, []);
  const links = (
    <nav className="space-y-1">
      {NAV.filter(([, , , roles]) => ctx && roles.includes(ctx.role)).map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === "/admin"} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-base no-underline lg:text-sm ${isActive ? "bg-slate-800 text-white" : "text-slate-300 hover:bg-slate-800"}`}>
          <Icon className="h-4 w-4" />{label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <TourProvider>
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3 text-white no-print">
        <div className="flex items-center gap-3">
          <Button variant="ghost" className="lg:hidden !px-2" onClick={() => setOpen(!open)} aria-label="Menu"><Menu className="h-5 w-5" /></Button>
          <Brand to="/admin" light />
          <span className="rounded bg-slate-700 px-2 py-0.5 text-xs uppercase tracking-wide">Internal · {ctx?.role}</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="hidden text-slate-300 md:inline">{ctx?.full_name}</span>
          <ThemeToggle className="text-slate-300 hover:text-white" />
          <Button variant="ghost" onClick={async () => { await signOut(); nav("/login"); }} className="!px-2 text-slate-300 hover:text-white">
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
      </header>
      <div className="flex">
        <aside className="hidden min-h-[calc(100vh-57px)] w-60 flex-none bg-slate-900 p-3 lg:block no-print">{links}</aside>
        <div className={`fixed inset-0 z-40 lg:hidden no-print ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
          <div className={`absolute inset-0 bg-slate-900/50 transition-opacity ${open ? "opacity-100" : "opacity-0"}`} onClick={() => setOpen(false)} />
          <aside className={`absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-slate-900 p-4 shadow-xl transition-transform ${open ? "translate-x-0" : "-translate-x-full"}`}>
            <div className="mb-4"><Brand to="/admin" light /></div>{links}
          </aside>
        </div>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-6 xl:px-14"><Outlet /></main>
      </div>
      <FooterNote />
    </div>
    </TourProvider>
  );
}

function FooterNote() {
  return <p className="px-6 pb-4 text-xs text-slate-400 no-print"><FileText className="mr-1 inline h-3 w-3" />Every PHI view, download and change is written to the audit log.</p>;
}
