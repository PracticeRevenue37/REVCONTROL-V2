import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import Page from "@/pages/public/Home";

export const Route = createFileRoute("/_public/")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/") }],
    meta: [
      { title: "REVCONTROL — Find the Revenue Your Claims Leave Behind" },
      {
        name: "description",
        content:
          "REVCONTROL: Upload your practice's billing reports and get a free, scored revenue cycle audit.",
      },
      { property: "og:title", content: "REVCONTROL — Find the Revenue Your Claims Leave Behind" },
      {
        property: "og:description",
        content:
          "REVCONTROL: Upload your practice's billing reports and get a free, scored revenue cycle audit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
