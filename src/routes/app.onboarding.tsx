import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Onboarding";

export const Route = createFileRoute("/app/onboarding")({
  head: () => ({
    meta: [
      { title: "Practice setup · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Practice setup in your audit portal." },
      { property: "og:title", content: "Practice setup · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Practice setup in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
