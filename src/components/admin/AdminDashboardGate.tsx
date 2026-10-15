import { useAuth } from '@/lib/auth';
import { Navigate } from '@/lib/router-compat';
import { Spinner } from '@/components/ui';
import { ControlCenter } from './ControlCenter';
import { allowControlCenter } from '@/lib/admin/control-center';
export function AdminDashboardGate() {
  const { ctx, loading } = useAuth();
  if (loading || !ctx) return <Spinner />;
  if (ctx.role !== 'admin') return <Navigate to="/admin/orgs" replace />;
  // Staff without a verified code this session go to the code screen (PRD 13.2).
  if (!allowControlCenter(ctx.role, ctx.aal, ctx.mfa_required !== false)) return <Navigate to="/mfa" replace />;
  return <>{ctx.mfa_required === false && <div role="alert" className="mx-4 mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">Two-step sign-in is not required for staff.</div>}<ControlCenter /></>;
}
