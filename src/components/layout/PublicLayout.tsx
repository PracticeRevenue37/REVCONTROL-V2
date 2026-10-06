import { BRAND_NAME } from "@/lib/constants";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "@/lib/router-compat";
import { Menu } from "lucide-react";
import { Brand } from "./Brand";
import { LinkButton, Button } from "@/components/ui";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { captureUtm, loadMarketingTags, setConsent } from "@/lib/tracking";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "./ThemeToggle";

export function PublicLayout() {
  const loc = useLocation();
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState(() => { try { return localStorage.getItem("cookie_consent") === null; } catch { return false; } });

  useEffect(() => { captureUtm(loc.search); loadMarketingTags(loc.pathname); setOpen(false); window.scrollTo(0, 0); }, [loc.pathname, loc.search]);

  const nav = [["/#how-it-works", "How it works"], ["/sample-report", "Sample report"], ["/security", "Security"]];
  return (
    <div className={`flex min-h-screen flex-col ${loc.pathname === "/" ? "landing-shell" : ""}`}>
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/95 backdrop-blur no-print">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:flex md:justify-between">
          <Brand />
          <nav className="hidden items-center gap-6 md:flex">
            {nav.map(([to, label]) => <NavLink key={to} to={to} className="text-sm text-slate-600 no-underline hover:text-slate-900">{label}</NavLink>)}
            {session ? <LinkButton to="/app" variant="secondary">My portal</LinkButton>
              : <Link to="/login" className="text-sm text-slate-600 no-underline hover:text-slate-900">Log in</Link>}
            <LinkButton to="/free-audit">Get your free audit</LinkButton>
            <ThemeToggle />
          </nav>
          <div className="flex items-center gap-1 md:hidden"><ThemeToggle /><Button variant="ghost" onClick={() => setOpen(!open)} aria-label="Menu"><Menu className="h-6 w-6" /></Button></div>
        </div>
        {open && (
          <nav className="space-y-2 border-t border-slate-100 px-4 py-3 md:hidden">
            {nav.map(([to, label]) => <Link key={to} to={to} className="block text-sm no-underline text-slate-700">{label}</Link>)}
            <Link to={session ? "/app" : "/login"} className="block text-sm no-underline text-slate-700">{session ? "My portal" : "Log in"}</Link>
            <LinkButton to="/free-audit" className="w-full">Get your free audit</LinkButton>
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-slate-200 bg-slate-50 no-print">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-slate-500 md:flex-row md:items-center md:justify-between">
          <div>© {new Date().getFullYear()} {BRAND_NAME}. Screening results, not legal advice.</div>
          <nav className="flex flex-wrap gap-4">
            <Link to="/security">Security</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>
            <Link to="/sample-report">Sample report</Link><a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </nav>
        </div>
      </footer>
      {banner && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white p-4 shadow-lg no-print">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 text-sm md:flex-row md:items-center md:justify-between">
            <p className="text-slate-600">We use cookies on our marketing pages to measure ads. Never inside the portal, and never with health information.</p>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => { setConsent(false); setBanner(false); }}>Decline</Button>
              <Button onClick={() => { setConsent(true); setBanner(false); loadMarketingTags(loc.pathname); }}>Accept</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
