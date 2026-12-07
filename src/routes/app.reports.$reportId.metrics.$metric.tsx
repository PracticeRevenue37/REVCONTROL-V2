import { createFileRoute } from "@tanstack/react-router";
import MetricClaims from "@/pages/portal/MetricClaims";

const title = "Claims behind a report metric · REVCONTROL";
const description = "Authorized, masked claim detail behind a saved REVCONTROL audit report metric.";

export const Route = createFileRoute("/app/reports/$reportId/metrics/$metric")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MetricClaims,
});
