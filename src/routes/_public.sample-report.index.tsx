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
          "Explore the REVLENS sample RCM and A/R audit, with fictional findings, scorecards and estimated opportunities.",
      },
      { property: "og:title", content: "Sample RCM & A/R Audit · REVLENS" },
      {
        property: "og:description",
        content:
          "Explore the REVLENS sample RCM and A/R audit, with fictional findings, scorecards and estimated opportunities.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
