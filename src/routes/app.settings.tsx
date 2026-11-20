import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Settings";

export const Route = createFileRoute("/app/settings")({
  head: () => ({
    meta: [
      { title: "Settings · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Settings in your audit portal." },
      { property: "og:title", content: "Settings · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Settings in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
