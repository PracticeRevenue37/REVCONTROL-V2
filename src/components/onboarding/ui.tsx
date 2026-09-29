import { useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { BarChart3, ClipboardList, FileSignature, LayoutDashboard, Menu, Settings, UploadCloud, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

export const inputCls =
  "w-full rounded-md border border-input bg-background px-3 py-2.5 text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30 disabled:bg-muted disabled:text-muted-foreground";
export const labelCls = "mb-1 block text-sm font-medium text-foreground";
export const btn =
  "inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-base font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50";
export const btnOutline =
  "inline-flex items-center justify-center rounded-md border border-input bg-background px-5 py-2.5 text-base font-medium text-foreground hover:bg-accent disabled:opacity-50";
export const btnDanger = "text-sm font-medium text-destructive hover:underline disabled:opacity-50";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function ErrorMsg({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-base text-destructive">
      {msg}
    </p>
  );
}

export function ReadOnlyNote({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
      You're viewing this as a practice member. Only the practice owner can make changes.
    </p>
  );
}

const NAV = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard },
  { to: "/app/onboarding", label: "Practice setup", icon: ClipboardList },
  { to: "/app/upload", label: "Upload center", icon: UploadCloud },
  { to: "/app/baa", label: "BAA", icon: FileSignature },
  { to: "/app/audits", label: "Audits", icon: BarChart3 },
  { to: "/app/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "") || "/";
  const [open, setOpen] = useState(false);
  const links = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.map(({ to, label, icon: Icon }) => {
        const active = path === to || (to !== "/app" && path.startsWith(to + "/"));
        return (
          <Link
            key={to}
            to={to}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-base font-medium ${active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent"}`}
          >
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border print:hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-2">
            <button className="rounded-md p-2 hover:bg-accent md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/app" className="text-lg font-semibold">
              RCM Audit <span className="text-primary">Platform</span>
            </Link>
          </div>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              navigate({ to: "/login", replace: true });
            }}
            className={btnOutline}
          >
            Logout
          </button>
        </div>
        {open && <div className="border-t border-border md:hidden">{links}</div>}
      </header>
      <div className="flex">
        <aside className="hidden w-60 shrink-0 border-r border-border md:block md:min-h-[calc(100vh-73px)] print:hidden">{links}</aside>
        <main className="mx-auto w-full max-w-5xl px-5 py-10 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}
