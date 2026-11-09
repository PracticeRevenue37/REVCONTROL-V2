import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { Navigate, useLocation } from "@/lib/router-compat";
import { isInternal, useAuth, type Role } from "@/lib/auth";
import { Spinner } from "@/components/ui";
import { needsCodeScreen } from "@/lib/mfa-policy";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const loc = useLocation();
  if (loading)
    return (
      <div className="p-8">
        <Spinner />
      </div>
    );
  if (!session) {
    if (loc.pathname === "/login") return null; // avoid stacking /login?next=/login?next=...
    return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  }
  return <>{children}</>;
}

/** Client portal: practice owners and members only. */
export function RequirePractice({ children }: { children: ReactNode }) {
  const { ctx, loading } = useAuth();
  if (loading)
    return (
      <div className="p-8">
        <Spinner />
      </div>
    );
  if (!ctx)
    return (
      <div className="p-8">
        <Spinner label="Loading your account..." />
      </div>
    );
  if (isInternal(ctx.role)) return <Navigate to="/admin" replace />;
  // Practice users are only asked for a code once they have turned two-step on themselves.
  return <NeedsCode>{children}</NeedsCode>;
}

/** If the user turned on two-step sign-in, require the 6-digit code before showing the portal. */
function NeedsCode({ children }: { children: ReactNode }) {
  const { ctx } = useAuth();
  const [state, setState] = useState<"checking" | "ok" | "code">("checking");
  useEffect(() => {
    supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(({ data, error }) =>
        setState(
          error
            ? "code"
            : needsCodeScreen(ctx?.role, data, ctx?.mfa_required !== false)
              ? "code"
              : "ok",
        ),
      )
      .catch(() => setState("code")); // fail closed: the code screen re-checks and lets users without a factor through
  }, [ctx?.role, ctx?.mfa_required]);
  if (state === "checking")
    return (
      <div className="p-8">
        <Spinner />
      </div>
    );
  if (state === "code") return <Navigate to="/mfa" replace />;
  return <>{children}</>;
}

/** Internal admin area: coder / sales / admin, with MFA (aal2) when required. */
export function RequireInternal({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { ctx, loading } = useAuth();
  if (loading)
    return (
      <div className="p-8">
        <Spinner />
      </div>
    );
  if (!ctx)
    return (
      <div className="p-8">
        <Spinner label="Loading your account..." />
      </div>
    );
  if (!isInternal(ctx.role)) return <Navigate to="/app" replace />;
  if (roles && !roles.includes(ctx.role)) return <Navigate to="/admin" replace />;
  // Staff always need the code (PRD 13.2); first sign-in sets up the authenticator on /mfa.
  return <NeedsCode>{children}</NeedsCode>;
}

export function Owner({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { ctx } = useAuth();
  return <>{ctx?.role === "practice_owner" ? children : fallback}</>;
}
