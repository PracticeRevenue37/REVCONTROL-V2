import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { AlertCentre, PlanNotice, TrendsCharts } from "@/components/monitoring/Trends";

function PortalTrends() {
  const { ctx } = useAuth();
  return (
    <div className="space-y-4">
      <PageHeader title="Trends" subtitle="Month by month for up to 12 months, with target lines." />
      {ctx?.org_id && <><PlanNotice orgId={ctx.org_id} /><AlertCentre orgId={ctx.org_id} compact /><TrendsCharts orgId={ctx.org_id} /></>}
    </div>
  );
}

const T = "Trends · REVLENS", D = "REVLENS: monthly denial rate, days in A/R, collections, short payments and practice score.";
export const Route = createFileRoute("/app/trends")({
  head: () => ({ meta: [{ title: T }, { name: "description", content: D }, { property: "og:title", content: T }, { property: "og:description", content: D }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: PortalTrends,
});
