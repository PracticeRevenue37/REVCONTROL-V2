import { BRAND_NAME } from "@/lib/constants";
import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Link, NavLink, Outlet, useLocation } from "@/lib/router-compat";
import { Menu } from "lucide-react";
import { Brand } from "./Brand";
import { LinkButton, Button } from "@/components/ui";
import { SUPPORT_EMAIL } from "@/lib/constants";

import { captureUtm, loadMarketingTags, setConsent } from "@/lib/tracking";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "./ThemeToggle";
import { MeshDrift } from "@/components/marketing/MeshDrift";
import { AuthShell } from "./AuthShell";

/** Authentication screens (PRD 12.2): shown on a dark glass stage with no site chrome. */
const AUTH_ROUTES = ["/login", "/signup", "/reset", "/reset-password", "/mfa", "/accept-invite"];
/** Audit intake and example report (PRD 12.1): no site navigation bar and no marketing footer. */
const AUDIT_ROUTES = ["/free-audit", "/sample-report", "/sample-report/hearing"];
const BARE_ROUTES = [...AUTH_ROUTES, ...AUDIT_ROUTES];
/** Example-report screens are self-contained documents with their own cover, so they need no site mark either. */
const DOCUMENT_ROUTES = ["/sample-report", "/sample-report/hearing"];

export function PublicLayout() {
  const loc = useLocation();
  const { session, ctx, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState(false);
  useEffect(() => {
    try {
      setBanner(localStorage.getItem("cookie_consent") === null);
    } catch {
      setBanner(false);
    }
  }, []);
  // While the next route's code is still loading, the router keeps the old page mounted.
  // Only switch to the auth/audit shell once the matching route has actually resolved,
  // so the previous page never flashes inside the new frame.
  const resolvedPath = useRouterState({
    select: (s) => s.matches[s.matches.length - 1]?.pathname ?? s.location.pathname,
  });

  useEffect(() => {
    captureUtm(loc.search);
    loadMarketingTags(loc.pathname);
    setOpen(false);
    window.scrollTo(0, 0);
  }, [loc.pathname, loc.search]);

  const nav = [
    ["/#how-it-works", "How it works"],
    ["/sample-report", "Sample report"],
    ["/pricing", "Pricing"],
    ["/security", "Security"],
  ];
  const path = (resolvedPath || loc.pathname).replace(/\/+$/, "") || "/";
  const isHome = path === "/";
  const auth = AUTH_ROUTES.includes(path);
  const bare = BARE_ROUTES.includes(path);
  const document = DOCUMENT_ROUTES.includes(path);

  if (isHome && (loading || (session && ctx))) {
    return (
      <main
        id="public-main"
        tabIndex={-1}
        className="flex min-h-dvh items-center justify-center bg-page px-4 text-ink"
      >
        <Outlet />
      </main>
    );
  }

  return (
    <div
      className={`public-shell flex min-h-dvh flex-col ${loc.pathname === "/" ? "landing-shell" : ""}`}
    >
      <a className="a11y-skip-link" href="#public-main">Skip to main content</a>
      {!bare && (
        <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/95 backdrop-blur no-print">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:flex md:justify-between">
            <Brand />
            <nav className="hidden items-center gap-6 md:flex">
              {nav.map(([to, label]) => (
                <NavLink
                  key={to}
                  to={to}
                  className="text-sm text-slate-600 no-underline hover:text-slate-900"
                >
                  {label}
                </NavLink>
              ))}
              <LinkButton to="/login" variant="secondary">
                Log in
              </LinkButton>
              <LinkButton to="/free-audit">Get your free audit</LinkButton>
              <ThemeToggle />
            </nav>
            <div className="flex items-center gap-1 md:hidden">
              <ThemeToggle />
              <Button variant="ghost" onClick={() => setOpen(!open)} aria-label="Menu">
                <Menu className="h-6 w-6" />
              </Button>
            </div>
          </div>
          {open && (
            <nav className="space-y-2 border-t border-slate-100 px-4 py-3 md:hidden">
              {nav.map(([to, label]) => (
                <Link key={to} to={to} className="block text-sm no-underline text-slate-700">
                  {label}
                </Link>
              ))}
              <Link
                to={session ? "/app" : "/login"}
                className="block text-sm no-underline text-slate-700"
              >
                {session ? "My portal" : "Log in"}
              </Link>
              <LinkButton to="/free-audit" className="w-full">
                Get your free audit
              </LinkButton>
            </nav>
          )}
        </header>
      )}
      {bare && !document && !auth && (
        <div className="no-print mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4">
          <Brand />
          <ThemeToggle />
        </div>
      )}
      <main id="public-main" tabIndex={-1} className="flex-1">
        {auth ? (
          <AuthShell bannerOpen={banner}>
            <Outlet />
          </AuthShell>
        ) : (
          <Outlet />
        )}
      </main>
      {!bare && (
        <footer className="no-print relative overflow-hidden bg-brand-900 text-brand-100">
          <MeshDrift />
          <div className="relative z-[1] mx-auto grid max-w-6xl gap-10 px-4 py-12 text-sm md:grid-cols-[1.6fr_1fr_1fr_1.4fr]">
            <div>
              <Brand light size="md" />
              <p className="mt-4 max-w-xs leading-relaxed text-brand-200/80">
                Independent revenue-cycle audits for medical practices — find the money your billing
                is leaving behind.
              </p>
            </div>
            <nav aria-label="Product">
              <h3 className="text-sm font-semibold text-white">Product</h3>
              <ul className="mt-4 space-y-2.5">
                {[
                  ["/#how-it-works", "How it works"],
                  ["/sample-report", "Sample report"],
                  ["/pricing", "Pricing"],
                  ["/security", "Security"],
                ].map(([to, label]) => (
                  <li key={to}>
                    <Link
                      to={to}
                      className="no-underline text-brand-200/90 transition hover:text-white"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <nav aria-label="Legal">
              <h3 className="text-sm font-semibold text-white">Legal</h3>
              <ul className="mt-4 space-y-2.5">
                {[
                  ["/privacy", "Privacy"],
                  ["/terms", "Terms"],
                ].map(([to, label]) => (
                  <li key={to}>
                    <Link
                      to={to}
                      className="no-underline text-brand-200/90 transition hover:text-white"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div>
              <h3 className="text-sm font-semibold text-white">Contact</h3>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="no-underline text-brand-200/90 transition hover:text-white"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                </li>
              </ul>
              <LinkButton to="/free-audit" className="mt-5 rounded-full">
                Get your free audit
              </LinkButton>
            </div>
          </div>
          <div className="relative z-[1] border-t border-white/10">
            <p className="mx-auto max-w-6xl px-4 py-4 text-center text-xs text-brand-200/70">
              © {new Date().getFullYear()} {BRAND_NAME} by UControl Billing. All rights reserved.
              Screening results, not legal advice.
            </p>
          </div>
        </footer>
      )}
      {banner && (
        <div
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white p-4 shadow-lg no-print ${auth ? "auth-banner" : ""}`}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-3 text-sm md:flex-row md:items-center md:justify-between">
            <p className="text-slate-600">
              We use cookies on our marketing pages to measure ads. Never inside the portal, and
              never with health information.
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setConsent(false);
                  setBanner(false);
                }}
              >
                Decline
              </Button>
              <Button
                onClick={() => {
                  setConsent(true);
                  setBanner(false);
                  loadMarketingTags(loc.pathname);
                }}
              >
                Accept
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
