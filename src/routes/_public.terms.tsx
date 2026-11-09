import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import { Terms as Page } from "@/pages/public/Legal";

export const Route = createFileRoute("/_public/terms")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/terms") }],
    meta: [
      { title: "Terms of service · REVLENS" },
      { name: "description", content: "REVLENS: Our terms of service." },
      { property: "og:title", content: "Terms of service · REVLENS" },
      { property: "og:description", content: "REVLENS: Our terms of service." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
