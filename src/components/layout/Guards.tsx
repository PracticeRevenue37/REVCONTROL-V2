import type { ReactNode } from "react";
import { Navigate, useLocation } from "@/lib/router-compat";
import { isInternal, useAuth, type Role } from "@/lib/auth";
import { Spinner } from "@/components/ui";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="p-8"><Spinner /></div>;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

/** Client portal: practice owners and members only. */
export function RequirePractice({ children }: { children: ReactNode }) {
  const { ctx, loading } = useAuth();
  if (loading) return <div className="p-8"><Spinner /></div>;
  if (!ctx) return <div className="p-8"><Spinner label="Loading your account..." /></div>;
  if (isInternal(ctx.role)) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

/** Internal admin area: coder / sales / admin, with MFA (aal2) when required. */
export function RequireInternal({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { ctx, loading } = useAuth();
  if (loading) return <div className="p-8"><Spinner /></div>;
  if (!ctx) return <div className="p-8"><Spinner label="Loading your account..." /></div>;
  if (!isInternal(ctx.role)) return <Navigate to="/app" replace />;
  if (ctx.mfa_required && ctx.aal !== "aal2") return <Navigate to="/mfa" replace />;
  if (roles && !roles.includes(ctx.role)) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

export function Owner({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const { ctx } = useAuth();
  return <>{ctx?.role === "practice_owner" ? children : fallback}</>;
}
