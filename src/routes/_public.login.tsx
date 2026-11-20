import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import Page from "@/pages/public/Login";

export const Route = createFileRoute("/_public/login")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/login") }],
    meta: [
      { title: "Log in · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Log in to your audit portal." },
      { property: "og:title", content: "Log in · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Log in to your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
