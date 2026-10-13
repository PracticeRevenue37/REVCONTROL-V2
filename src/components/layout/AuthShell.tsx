import type { ReactNode } from "react";
import { Link } from "@/lib/router-compat";
import urevLogo from "@/assets/urev-logo.png";

/**
 * Dark glass stage for the authentication screens (PRD 12.2): sign-in, sign-up,
 * password reset, two-step verification and team invitations.
 * Presentation only — every form, alert and security step still comes from the page itself.
 */
export function AuthShell({ children, bannerOpen = false }: { children: ReactNode; bannerOpen?: boolean }) {
  return (
    <div className="auth-shell" data-banner={bannerOpen ? "on" : "off"}>
      <div className="auth-card">
        <Link to="/" className="auth-mark" aria-label="UREV — home"><img src={urevLogo} alt="UREV" /></Link>
        {children}
      </div>
    </div>
  );
}
