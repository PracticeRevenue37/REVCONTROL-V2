import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import Page from "@/pages/public/SampleReport";

export const Route = createFileRoute("/_public/sample-report/")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/sample-report") }],
    meta: [
      { title: "Sample RCM & A/R Audit · REVLENS" },
      {
        name: "description",
        content:
          "REVLENS: Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit.",
      },
      { property: "og:title", content: "Sample RCM & A/R Audit · REVLENS" },
      {
        property: "og:description",
        content:
          "REVLENS: Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
