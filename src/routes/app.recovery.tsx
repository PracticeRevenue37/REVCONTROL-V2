import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { RecoveryLedger } from "@/components/recovery/RecoveryLedger";
import { DemoNotice } from "@/components/monitoring/DemoNotice";

function PortalRecovery() {
  const { ctx } = useAuth();
  return (
    <div>
      <PageHeader
        title="Recovery"
        subtitle="Every dollar your audits found, and the payments that prove it came back."
      />
      {ctx?.org_id && <DemoNotice orgId={ctx.org_id} />}
      {ctx?.org_id && <RecoveryLedger orgId={ctx.org_id} />}
    </div>
  );
}

const T = "Recovery · REVCONTROL",
  D = "REVCONTROL: track identified, recovered and open dollars with payment evidence.";
export const Route = createFileRoute("/app/recovery")({
  head: () => ({
    meta: [
      { title: T },
      { name: "description", content: D },
      { property: "og:title", content: T },
      { property: "og:description", content: D },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PortalRecovery,
});
