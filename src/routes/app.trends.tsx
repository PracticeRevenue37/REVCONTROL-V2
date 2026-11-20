import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { AlertCentre, MonitoringGate, TrendsCharts } from "@/components/monitoring/Trends";
import { DemoNotice } from "@/components/monitoring/DemoNotice";

function PortalTrends() {
  const { ctx } = useAuth();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Trends"
        subtitle="Month by month for up to 12 months, with target lines."
      />
      {ctx?.org_id && <DemoNotice orgId={ctx.org_id} />}
      {ctx?.org_id && (
        <MonitoringGate orgId={ctx.org_id} what="Trends">
          <AlertCentre orgId={ctx.org_id} compact />
          <TrendsCharts orgId={ctx.org_id} />
        </MonitoringGate>
      )}
    </div>
  );
}

const T = "Trends · REVCONTROL",
  D = "REVCONTROL: monthly denial rate, days in A/R, collections, short payments and practice score.";
export const Route = createFileRoute("/app/trends")({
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
  component: PortalTrends,
});
