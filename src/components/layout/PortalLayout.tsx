import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "@/lib/router-compat";
import { ClipboardList, FileBarChart, Gauge, ListChecks, LogOut, Menu, MessageCircleQuestion, Settings, UploadCloud } from "lucide-react";
import { Brand } from "./Brand";
import { useAuth } from "@/lib/auth";
import { dropTagsForPrivateArea } from "@/lib/tracking";

const NAV = [
  ["/app", "Dashboard", Gauge], ["/app/onboarding", "Setup", ListChecks], ["/app/upload", "Upload center", UploadCloud],
  ["/app/questionnaire", "Workflow questions", ClipboardList], ["/app/audits", "Audits and reports", FileBarChart],
  ["/app/assistant", "Audit Guide (help)", MessageCircleQuestion], ["/app/settings", "Settings", Settings],
] as const;

export function PortalLayout() {
  const { ctx, signOut } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => { dropTagsForPrivateArea(); }, []);
  const links = (
    <nav className="space-y-1">
      {NAV.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === "/app"} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2 text-sm no-underline ${isActive ? "bg-brand-50 font-medium text-brand-800" : "text-slate-600 hover:bg-slate-100"}`}>
          <Icon className="h-4 w-4" />{label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 no-print">
        <div className="flex items-center gap-3">
          <button className="lg:hidden" onClick={() => setOpen(!open)} aria-label="Menu"><Menu className="h-5 w-5" /></button>
          <Brand to="/app" />
          <span className="hidden text-sm text-slate-400 sm:inline">|</span>
          <span className="hidden text-sm font-medium text-slate-700 sm:inline">{ctx?.org_name}</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-slate-500 md:inline">{ctx?.full_name}</span>
          <button onClick={async () => { await signOut(); nav("/login"); }} className="flex items-center gap-1 text-slate-600 hover:text-slate-900">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <aside className="hidden w-56 flex-none lg:block no-print">{links}</aside>
        {open && <aside className="fixed inset-0 top-14 z-20 bg-white p-4 lg:hidden">{links}</aside>}
        <main className="min-w-0 flex-1"><Outlet /></main>
      </div>
    </div>
  );
}
