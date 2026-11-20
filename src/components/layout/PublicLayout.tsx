import { BRAND_NAME } from "@/lib/constants";
import { useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Link, Outlet, useLocation } from "@/lib/router-compat";
import { Menu, X, ArrowRight } from "lucide-react";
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
/** Example-report screens are self-contained documents with their own cover, so they need no site mark either. */
const DOCUMENT_ROUTES = ["/sample-report", "/sample-report/hearing"];

export function PublicLayout({ children }: { children?: ReactNode } = {}) {
  const loc = useLocation();
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");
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

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 80);
      const ids = ["how-it-works", "sample-report", "security", "faq"];
      const current = ids.filter((id) => {
        const section = window.document.getElementById(id);
        return section && section.getBoundingClientRect().top <= 160;
      }).at(-1);
      setActive(current ?? "");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [loc.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const nav = [
    ["/#how-it-works", "How it works"],
    ["/#sample-report", "Sample report"],
    ["/#security", "Security"],
    ["/#faq", "FAQ"],
  ];
  const path = (resolvedPath || loc.pathname).replace(/\/+$/, "") || "/";
  const auth = AUTH_ROUTES.includes(path);
  const document = DOCUMENT_ROUTES.includes(path);

  return (
    <div
      className={`public-shell flex min-h-dvh flex-col ${loc.pathname === "/" ? "landing-shell" : ""}`}
    >
      <a className="a11y-skip-link" href="#public-main">Skip to main content</a>
        <header className={`site-header sticky top-0 z-30 no-print ${scrolled ? "is-solid" : ""}`}>
          <div className="site-container grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 lg:flex lg:justify-between">
            <Brand />
            <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
              {nav.map(([to, label]) => (
                <a
                  key={to}
                  href={to}
                  aria-current={loc.pathname === "/" && active === to?.split("#")[1] ? "location" : undefined}
                  className="site-nav-link"
                >
                  {label}
                </a>
              ))}
              <LinkButton to="/login" variant="secondary">
                Log in
              </LinkButton>
              <LinkButton to="/free-audit">Free audit <ArrowRight size={14} /></LinkButton>
              <ThemeToggle />
            </nav>
            <div className="flex items-center gap-1 lg:hidden">
              <ThemeToggle />
              <Button variant="ghost" onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="public-menu">
                {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </Button>
            </div>
          </div>
          {open && (
            <nav id="public-menu" aria-label="Mobile" className="site-container space-y-2 py-4 lg:hidden">
              {nav.map(([to, label]) => (
                <a key={to} href={to} onClick={() => setOpen(false)} className="site-nav-link block py-2">
                  {label}
                </a>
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
      <main id="public-main" tabIndex={-1} className="flex-1">
        <div className={auth ? "public-auth" : document ? "public-document" : path === "/" && !children ? "" : "public-content"}>
        {children ?? (auth ? (
          <AuthShell bannerOpen={banner}>
            <Outlet />
          </AuthShell>
        ) : (
          <Outlet />
        ))}
        </div>
      </main>
        <footer className="no-print relative overflow-hidden bg-brand-900 text-brand-100">
          <MeshDrift />
          <div className="site-container relative z-[1] grid gap-10 py-16 text-sm md:grid-cols-[1.6fr_1fr_1fr_1.4fr]">
            <div>
              <Brand light size="md" />
              <p className="mt-4 max-w-xs leading-relaxed text-brand-200/80">
                Independent revenue-cycle audits for medical practices — find the money your billing
                is leaving behind.
              </p>
            </div>
            <nav aria-label="Product">
              <h3 className="site-eyebrow">[ Product ]</h3>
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
              <h3 className="site-eyebrow">[ Legal ]</h3>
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
              <h3 className="site-eyebrow">[ Contact ]</h3>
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
              <LinkButton to="/free-audit" className="mt-5">
                Get your free audit <ArrowRight size={14} />
              </LinkButton>
            </div>
          </div>
          <div className="relative z-[1] border-t border-white/10">
            <div className="site-container footer-bottom flex flex-col gap-4 py-6 text-xs md:flex-row md:justify-between"><p>
              © {new Date().getFullYear()} {BRAND_NAME} by UControl Billing. All rights reserved.
              Screening results, not legal advice.
            </p><nav aria-label="Footer policies" className="flex gap-3"><Link to="/privacy">Privacy</Link><span aria-hidden="true">·</span><Link to="/terms">Terms</Link></nav></div>
          </div>
        </footer>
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
