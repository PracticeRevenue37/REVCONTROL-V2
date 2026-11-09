import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ClaimScrubber } from "@/components/claims/ClaimScrubber";
export default function Claims() {
  const { ctx } = useAuth();
  return (
    <div>
      <PageHeader title="Claim scrubber" subtitle="Pre-submission risk and suggested corrections" />
      {ctx?.org_id && <ClaimScrubber orgId={ctx.org_id} />}
    </div>
  );
}
