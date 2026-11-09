import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import { Privacy as Page } from "@/pages/public/Legal";

export const Route = createFileRoute("/_public/privacy")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/privacy") }],
    meta: [
      { title: "Privacy policy · REVLENS" },
      { name: "description", content: "REVLENS: Our privacy policy." },
      { property: "og:title", content: "Privacy policy · REVLENS" },
      { property: "og:description", content: "REVLENS: Our privacy policy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
