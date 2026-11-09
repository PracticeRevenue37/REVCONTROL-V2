import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/RunStatus";

export const Route = createFileRoute("/app/audits/$runId/status")({
  head: () => ({
    meta: [
      { title: "Audit status · REVLENS" },
      { name: "description", content: "REVLENS: Audit status in your audit portal." },
      { property: "og:title", content: "Audit status · REVLENS" },
      { property: "og:description", content: "REVLENS: Audit status in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
