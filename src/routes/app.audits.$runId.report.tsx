import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Report";

export const Route = createFileRoute("/app/audits/$runId/report")({
  head: () => ({
    meta: [
      { title: "Audit report · REVLENS" },
      { name: "description", content: "REVLENS: Audit report in your audit portal." },
      { property: "og:title", content: "Audit report · REVLENS" },
      { property: "og:description", content: "REVLENS: Audit report in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
