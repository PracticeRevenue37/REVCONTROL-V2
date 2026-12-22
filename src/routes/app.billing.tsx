import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Billing";

export const Route = createFileRoute("/app/billing")({
  head: () => ({
    meta: [
      { title: "Billing · REVCONTROL" },
      {
        name: "description",
        content: "REVCONTROL: plan, usage and payment details for your practice.",
      },
      { property: "og:title", content: "Billing · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: plan, usage and payment details for your practice.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
