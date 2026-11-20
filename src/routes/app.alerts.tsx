import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { AlertCentre, MonitoringGate } from "@/components/monitoring/Trends";
import { DemoNotice } from "@/components/monitoring/DemoNotice";

function PortalAlerts() {
  const { ctx } = useAuth();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Alerts"
        subtitle="What changed this month, the likely driver and what to do next."
      />
      {ctx?.org_id && <DemoNotice orgId={ctx.org_id} />}
      {ctx?.org_id && (
        <MonitoringGate orgId={ctx.org_id} what="Alerts">
          <AlertCentre orgId={ctx.org_id} />
        </MonitoringGate>
      )}
    </div>
  );
}

const T = "Alerts · REVCONTROL",
  D = "REVCONTROL: rule-based monthly alerts with drivers and suggested actions.";
export const Route = createFileRoute("/app/alerts")({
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
  component: PortalAlerts,
});
