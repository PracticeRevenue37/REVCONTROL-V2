import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Onboarding";

export const Route = createFileRoute("/app/onboarding")({
  head: () => ({
    meta: [
      { title: "Practice setup · REVLENS" },
      { name: "description", content: "REVLENS: Practice setup in your audit portal." },
      { property: "og:title", content: "Practice setup · REVLENS" },
      { property: "og:description", content: "REVLENS: Practice setup in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
