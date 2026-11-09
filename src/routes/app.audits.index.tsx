import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Audits";

export const Route = createFileRoute("/app/audits/")({
  head: () => ({
    meta: [
      { title: "Audits · REVLENS" },
      { name: "description", content: "REVLENS: Audits in your audit portal." },
      { property: "og:title", content: "Audits · REVLENS" },
      { property: "og:description", content: "REVLENS: Audits in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
