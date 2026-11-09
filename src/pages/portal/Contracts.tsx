import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { Contracts } from "@/components/contracts/Contracts";
export default function PracticeContracts() {
  const { ctx } = useAuth();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Payer contracts"
        subtitle="Expected allowances, contractual variance and contract health"
      />
      {ctx?.org_id && <Contracts orgId={ctx.org_id} />}
    </div>
  );
}
