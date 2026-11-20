import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/ColumnMap";

export const Route = createFileRoute("/app/upload/$fileId/map")({
  head: () => ({
    meta: [
      { title: "Map columns · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Map columns in your audit portal." },
      { property: "og:title", content: "Map columns · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Map columns in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
