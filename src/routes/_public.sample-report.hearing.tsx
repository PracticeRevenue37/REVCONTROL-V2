import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import { RcmReport } from "@/components/report-rcm/Report";
import { demoHearingReport } from "@/data/demoHearingReport";

export const Route = createFileRoute("/_public/sample-report/hearing")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/sample-report/hearing") }],
    meta: [
      { title: "Harborlight Hearing Center sample audit · REVLENS" },
      {
        name: "description",
        content:
          "REVLENS: Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit.",
      },
      { property: "og:title", content: "Harborlight Hearing Center sample audit · REVLENS" },
      {
        property: "og:description",
        content:
          "REVLENS: Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <RcmReport report={demoHearingReport} sample />,
});
