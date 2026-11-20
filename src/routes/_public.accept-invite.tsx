import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/AcceptInvite";

export const Route = createFileRoute("/_public/accept-invite")({
  head: () => ({
    meta: [
      { title: "Accept invitation · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Accept your invitation to join a practice." },
      { property: "og:title", content: "Accept invitation · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: Accept your invitation to join a practice.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
