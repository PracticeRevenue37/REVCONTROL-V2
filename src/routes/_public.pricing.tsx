import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import Page from "@/pages/public/Pricing";

export const Route = createFileRoute("/_public/pricing")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/pricing") }],
    meta: [
      { title: "Plans and pricing · REVCONTROL" },
      {
        name: "description",
        content: "REVCONTROL: compare Free Audit, Essentials and Complete plans.",
      },
      { property: "og:title", content: "Plans and pricing · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: compare Free Audit, Essentials and Complete plans.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
