import { Alert } from "@/components/ui";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

export function DemoNotice({ orgId }: { orgId: string }) {
  const demo = useAsync(() => rpc<boolean>("summit_demo_active", { p_org: orgId }), [orgId]);
  return demo.data ? (
    <Alert>DEMO DATA · Synthetic monitoring and payment records. Not real practice results.</Alert>
  ) : null;
}
