import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import Page from "@/pages/public/FreeAudit";

export const Route = createFileRoute("/_public/free-audit")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/free-audit") }],
    meta: [
      { title: "Get your free audit · REVCONTROL" },
      {
        name: "description",
        content: "REVCONTROL: Sign up for a free revenue cycle audit for your practice.",
      },
      { property: "og:title", content: "Get your free audit · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: Sign up for a free revenue cycle audit for your practice.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
