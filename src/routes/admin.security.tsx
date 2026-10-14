import { createFileRoute } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { Navigate, Link } from '@/lib/router-compat';
import { ShieldCheck } from 'lucide-react';
import { TwoStepNeeded } from '@/components/admin/TwoStepNeeded';
export const Route = createFileRoute('/admin/security')({
  head: () => ({ meta: [{ title: 'Security center · UControl Billing' }, { name:'description',content:'Administrative security monitoring and access review.' }, { property:'og:title',content:'Security center · UControl Billing' }, { property:'og:description',content:'Administrative security monitoring and access review.' }, {property:'og:type',content:'website'}, {name:'twitter:card',content:'summary'}, {name:'robots',content:'noindex'}] }),
  component: SecurityCenter,
});
function SecurityCenter() {
  const { ctx } = useAuth();
  if (!ctx) return null;
  if (ctx.role !== 'admin') return <Navigate to="/admin/orgs" replace />;
  if (ctx.aal !== 'aal2') return <TwoStepNeeded area="Security center" />;
  return <div className="control-center"><div className="control-header"><div><p>Administration / Security</p><h1>Security center</h1></div><ShieldCheck /></div><section className="control-panel"><h2>Security event monitoring not connected</h2><p className="control-caption mt-3">Failed login history, suspicious alert detection and account-lock telemetry are not available from the current application records.</p><div className="control-dialog-actions"><Link to="/admin/users">Review users and MFA</Link><Link to="/admin/audit-log">Review audit log</Link></div></section></div>;
}
