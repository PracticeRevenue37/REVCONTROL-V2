import type { ReactNode } from "react";
import { Link, useLocation } from "@/lib/router-compat";
import revcontrolLogo from "@/assets/revcontrol-logo.png.asset.json";

/**
 * Split-screen stage for the authentication screens: soft gradient panel on the left,
 * the page's own real form on the right. Presentation only — forms, alerts and security steps
 * still come from each page.
 */
const STATEMENTS: Record<string, string> = {
  "/login": "Welcome back. Your audits are right where you left them.",
  "/signup": "Find the revenue your claims leave behind, all in one place.",
  "/reset": "Locked out? We'll get you back to your reports in a minute.",
  "/reset-password": "Set a new password and pick up where you left off.",
  "/mfa": "One more step to keep your practice data protected.",
  "/accept-invite": "Join your team and review audit findings together.",
};

export function AuthShell({
  children,
  bannerOpen = false,
}: {
  children: ReactNode;
  bannerOpen?: boolean;
}) {
  const { pathname } = useLocation();
  const statement = STATEMENTS[pathname] ?? STATEMENTS["/login"];
  return (
    <div className="auth-shell" data-banner={bannerOpen ? "on" : "off"}>
      <div className="auth-frame">
        <aside className="auth-visual" aria-hidden="false">
          <span className="auth-blob auth-blob-a" />
          <span className="auth-blob auth-blob-b" />
          <span className="auth-blob auth-blob-c" />
          <Link to="/" className="auth-mark" aria-label="REVCONTROL — home">
            <img src={revcontrolLogo.url} alt="REVCONTROL" />
          </Link>
          <div className="auth-statement">
            <p className="auth-big" key={pathname}>
              {statement}
            </p>
          </div>
        </aside>
        <section className="auth-form">
          <div className="auth-form-inner" key={pathname}>
            <svg className="auth-star" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
