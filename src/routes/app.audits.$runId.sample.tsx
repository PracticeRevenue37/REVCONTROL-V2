import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Tier2Sample";

export const Route = createFileRoute("/app/audits/$runId/sample")({
  head: () => ({
    meta: [
      { title: "Chart review sample · REVLENS" },
      { name: "description", content: "REVLENS: Chart review sample in your audit portal." },
      { property: "og:title", content: "Chart review sample · REVLENS" },
      { property: "og:description", content: "REVLENS: Chart review sample in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
