import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/ColumnMap";

export const Route = createFileRoute("/app/upload/$fileId/map")({
  head: () => ({
    meta: [
      { title: "Map columns · REVLENS" },
      { name: "description", content: "REVLENS: Map columns in your audit portal." },
      { property: "og:title", content: "Map columns · REVLENS" },
      { property: "og:description", content: "REVLENS: Map columns in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
