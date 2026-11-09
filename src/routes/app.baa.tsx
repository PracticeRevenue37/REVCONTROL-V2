import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Baa";

export const Route = createFileRoute("/app/baa")({
  head: () => ({
    meta: [
      { title: "Business Associate Agreement · REVLENS" },
      {
        name: "description",
        content: "REVLENS: Business Associate Agreement in your audit portal.",
      },
      { property: "og:title", content: "Business Associate Agreement · REVLENS" },
      {
        property: "og:description",
        content: "REVLENS: Business Associate Agreement in your audit portal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
