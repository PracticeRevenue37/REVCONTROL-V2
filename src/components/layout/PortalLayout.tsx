import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "@/lib/router-compat";
import { ClipboardList, FileBarChart, Gauge, ListChecks, LogOut, Menu, MessageCircleQuestion, Settings, UploadCloud, UserRound } from "lucide-react";
import { Brand } from "./Brand";
import { useAuth } from "@/lib/auth";
import { dropTagsForPrivateArea } from "@/lib/tracking";
import { Button } from "@/components/ui";
import { ThemeToggle } from "./ThemeToggle";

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
    <nav className="space-y-1" aria-label="Practice navigation">
      {NAV.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === "/app"} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-base no-underline lg:text-sm ${isActive ? "bg-brand-700 font-semibold text-white" : "text-slate-600 hover:bg-slate-100"}`}>
          <Icon className="h-4 w-4 shrink-0" />{label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="flex min-h-screen bg-page">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-white px-4 py-6 lg:flex no-print">
        <div className="mb-10 px-2"><Brand to="/app" /></div>
        {links}
        <div className="mt-auto border-t border-line pt-5">
          <p className="truncate px-3 text-sm font-semibold text-ink-heading" title={ctx?.full_name ?? undefined}>{ctx?.full_name}</p>
          <p className="truncate px-3 text-xs text-ink-muted" title={ctx?.org_name ?? undefined}>{ctx?.org_name}</p>
          <div className="mt-3 space-y-1">
            <Button variant="ghost" className="w-full justify-start" onClick={() => { setOpen(false); nav("/app/settings?tab=profile"); }}><UserRound className="h-4 w-4" /> My profile</Button>
            <Button variant="ghost" className="w-full justify-start" onClick={() => { setOpen(false); nav("/app/settings"); }}><Settings className="h-4 w-4" /> Settings</Button>
          </div>
          <Button variant="ghost" className="mt-1 w-full justify-start" onClick={async () => { await signOut(); nav("/login"); }}><LogOut className="h-4 w-4" /> Sign out</Button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-line bg-white px-4 md:px-8 no-print">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="ghost" className="!px-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}><Menu className="h-5 w-5" /></Button>
            <div className="lg:hidden"><Brand to="/app" /></div>
            <span className="hidden truncate text-sm font-medium text-ink-heading lg:block" title={ctx?.org_name ?? undefined}>{ctx?.org_name}</span>
          </div>
          <div className="flex items-center gap-2"><span className="hidden truncate text-sm text-ink-muted sm:block lg:max-w-64">{ctx?.full_name}</span><ThemeToggle /></div>
        </header>
        {open && <div className="fixed inset-0 z-40 lg:hidden no-print">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-white p-4 shadow-xl" aria-label="Mobile navigation">
            <div className="mb-7 flex items-center justify-between"><Brand to="/app" /><Button variant="ghost" onClick={() => setOpen(false)} aria-label="Close menu">✕</Button></div>
            {links}
            <div className="mt-4 space-y-1 border-t border-line pt-4">
              <Button variant="ghost" className="w-full justify-start" onClick={() => { setOpen(false); nav("/app/settings?tab=profile"); }}><UserRound className="h-4 w-4" /> My profile</Button>
              <Button variant="ghost" className="w-full justify-start" onClick={() => { setOpen(false); nav("/app/settings"); }}><Settings className="h-4 w-4" /> Settings</Button>
            </div>
            <Button variant="ghost" className="mt-auto justify-start" onClick={async () => { await signOut(); nav("/login"); }}><LogOut className="h-4 w-4" /> Sign out</Button>
          </aside>
        </div>}
        <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 md:px-8 md:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
