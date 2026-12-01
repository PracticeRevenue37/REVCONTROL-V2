import { createFileRoute } from "@tanstack/react-router";
import { Alert, PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { AdjustmentsLog } from "@/components/adjustments/AdjustmentsLog";

function PortalAdjustments() {
  const { ctx } = useAuth();
  const enabled = useAsync(
    () =>
      ctx?.org_id
        ? rpc<boolean>("feature_enabled", { p_flag: "adjustments_log", p_org: ctx.org_id })
        : Promise.resolve(false),
    [ctx?.org_id],
  );
  return (
    <div>
      <PageHeader
        title="Adjustments log"
        subtitle="Review the last 12 months of adjustments and write-offs and mark items for reversal."
      />
      {enabled.data === true && ctx?.org_id ? (
        <AdjustmentsLog orgId={ctx.org_id} />
      ) : enabled.loading ? null : (
        <Alert kind="info">
          The Adjustments log is not enabled for your practice yet. Contact support to turn it on.
        </Alert>
      )}
    </div>
  );
}

const T = "Adjustments log · REVCONTROL",
  D = "REVCONTROL: review 12-month adjustments and write-offs, flags, and reversal notes.";
export const Route = createFileRoute("/app/adjustments")({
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
  component: PortalAdjustments,
});