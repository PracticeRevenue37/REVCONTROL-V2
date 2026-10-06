import { BRAND_NAME } from "@/lib/constants";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "@/lib/router-compat";
import { Menu } from "lucide-react";
import { Brand } from "./Brand";
import { LinkButton, Button } from "@/components/ui";
import { SUPPORT_EMAIL } from "@/lib/constants";

/* Placeholder social links — swap href for the real profiles when provided. */
const socials = [
  { label: "LinkedIn", href: "#", path: "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" },
  { label: "Facebook", href: "#", path: "M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.45 2.89h-2.33v6.99A10 10 0 0 0 22 12z" },
  { label: "YouTube", href: "#", path: "M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" },
  { label: "Email", href: `mailto:${SUPPORT_EMAIL}`, path: "M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" },
];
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
      <footer className="no-print bg-brand-900 text-brand-100">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 text-sm md:grid-cols-[1.6fr_1fr_1fr_1.4fr]">
          <div>
            <Brand light />
            <p className="mt-4 max-w-xs leading-relaxed text-brand-200/80">
              Independent revenue-cycle audits for medical practices — find the money your billing is leaving behind.
            </p>
            <div className="mt-5 flex gap-2">
              {socials.map(({ label, href, path }) => (
                <a key={label} href={href} aria-label={label} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-brand-100 transition hover:bg-white/20 hover:text-white">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true"><path d={path} /></svg>
                </a>
              ))}
            </div>
          </div>
          <nav aria-label="Product">
            <h3 className="text-sm font-semibold text-white">Product</h3>
            <ul className="mt-4 space-y-2.5">
              {[["/#how-it-works", "How it works"], ["/sample-report", "Sample report"], ["/security", "Security"]].map(([to, label]) => (
                <li key={to}><Link to={to} className="no-underline text-brand-200/90 transition hover:text-white">{label}</Link></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Legal">
            <h3 className="text-sm font-semibold text-white">Legal</h3>
            <ul className="mt-4 space-y-2.5">
              {[["/privacy", "Privacy"], ["/terms", "Terms"]].map(([to, label]) => (
                <li key={to}><Link to={to} className="no-underline text-brand-200/90 transition hover:text-white">{label}</Link></li>
              ))}
            </ul>
          </nav>
          <div>
            <h3 className="text-sm font-semibold text-white">Contact</h3>
            <ul className="mt-4 space-y-2.5">
              <li><a href={`mailto:${SUPPORT_EMAIL}`} className="no-underline text-brand-200/90 transition hover:text-white">{SUPPORT_EMAIL}</a></li>
            </ul>
            <LinkButton to="/free-audit" className="mt-5 rounded-full">Get your free audit</LinkButton>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-6xl px-4 py-4 text-center text-xs text-brand-200/70">
            © {new Date().getFullYear()} {BRAND_NAME}. All rights reserved. Screening results, not legal advice.
          </p>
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
