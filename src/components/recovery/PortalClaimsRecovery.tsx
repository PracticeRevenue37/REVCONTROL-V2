import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { RecoveryLedger } from "./RecoveryLedger";
import { DemoNotice } from "@/components/monitoring/DemoNotice";
export function PortalClaimsRecovery() {
  const { ctx } = useAuth();
  return <div><PageHeader title="Claims" subtitle="Every dollar your audits found, and the payments that prove it came back." />{ctx?.org_id && <><DemoNotice orgId={ctx.org_id} /><RecoveryLedger orgId={ctx.org_id} /></>}</div>;
}
