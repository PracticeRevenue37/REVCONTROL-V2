import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "@/lib/router-compat";
import { ChevronDown, ClipboardList, FileBarChart, Gauge, ListChecks, LogOut, Menu, Settings as SettingsIcon, UploadCloud, UserRound } from "lucide-react";
import { Brand } from "./Brand";
import { useAuth } from "@/lib/auth";
import { dropTagsForPrivateArea } from "@/lib/tracking";
import { Button } from "@/components/ui";
import { ThemeToggle } from "./ThemeToggle";
import { TourProvider } from "@/components/tour/TourProvider";
import chatImg from "@/assets/chat-guide.png";

const NAV = [
  ["/app", "Dashboard", Gauge], ["/app/onboarding", "Setup", ListChecks], ["/app/upload", "Upload center", UploadCloud],
  ["/app/questionnaire", "Workflow questions", ClipboardList], ["/app/audits", "Audits and reports", FileBarChart],

] as const;

/** Bottom-of-sidebar user button: avatar + name + down arrow, expands to profile options. */
function UserMenu({ ctx, signOut, nav, close }: {
  ctx: { full_name?: string | null; org_name?: string | null } | null | undefined;
  signOut: () => Promise<void>;
  nav: (to: string) => void;
  close: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const name = ctx?.full_name ?? "My account";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  const item = "w-full justify-start";
  return (
    <div className="border-t border-line pt-4">
      <Button type="button" variant="ghost" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}
        className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{initials}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink-heading" title={name}>{name}</span>
          <span className="block truncate text-xs text-ink-muted" title={ctx?.org_name ?? undefined}>{ctx?.org_name}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${menuOpen ? "rotate-180" : ""}`} />
      </Button>
      {menuOpen && (
        <div className="mt-1 space-y-1">
          <Button variant="ghost" className={item} onClick={() => { close(); nav("/app/settings?tab=profile"); }}><UserRound className="h-4 w-4" /> Edit profile</Button>
          <Button variant="ghost" className={item} onClick={() => { close(); nav("/app/settings"); }}><SettingsIcon className="h-4 w-4" /> Settings</Button>
          <Button variant="ghost" className={item} onClick={async () => { close(); await signOut(); nav("/login"); }}><LogOut className="h-4 w-4" /> Sign out</Button>
        </div>
      )}
    </div>
  );
}


export function PortalLayout() {
  const { ctx, signOut } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const onDashboard = pathname === "/app" || pathname === "/app/";
  const onChatPage = pathname.startsWith("/app/assistant");
  const [open, setOpen] = useState(false);
  useEffect(() => { dropTagsForPrivateArea(); }, []);
  const links = (
    <nav className="space-y-1" aria-label="Practice navigation">
      {NAV.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} data-tour={to === "/app/upload" ? "nav-upload" : to === "/app/audits" ? "nav-audits" : undefined} end={to === "/app"} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-base no-underline lg:text-sm ${isActive ? "bg-brand-700 font-semibold text-white" : "text-slate-600 hover:bg-slate-100"}`}>
          <Icon className="h-4 w-4 shrink-0" />{label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <TourProvider>
    <div className={`flex min-h-screen bg-page ${onDashboard ? "dashboard-shell" : ""}`}>
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-white px-4 py-6 lg:flex no-print">
        <div className="mb-10 px-2"><Brand to="/app" /></div>
        {links}
        <div className="mt-auto">
          <UserMenu ctx={ctx} signOut={signOut} nav={(to) => nav(to)} close={() => setOpen(false)} />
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
            <div className="mt-auto">
              <UserMenu ctx={ctx} signOut={signOut} nav={(to) => nav(to)} close={() => setOpen(false)} />
            </div>
          </aside>
        </div>}
        {!onChatPage && <Button type="button" variant="ghost" data-tour="help-button" onClick={() => nav("/app/assistant")} title="Audit Guide (help)" aria-label="Audit Guide (help)"
          className={`no-print fixed right-4 z-40 flex h-16 w-16 items-center justify-center rounded-full transition-transform hover:scale-105 motion-reduce:transition-none ${onChatPage ? "bottom-24" : "bottom-4"}`}>
          <img src={chatImg} alt="" aria-hidden="true" className="h-16 w-16 object-contain drop-shadow-[0_8px_18px_rgba(11,64,82,0.35)]" />
        </Button>}
        <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 md:px-8 md:py-8"><Outlet /></main>
      </div>
    </div>
    </TourProvider>
  );
}
