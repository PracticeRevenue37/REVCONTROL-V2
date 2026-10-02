import { createFileRoute } from "@tanstack/react-router";
import { RcmReport } from "@/components/report-rcm/Report";
import { demoHearingReport } from "@/data/demoHearingReport";
import { withExtraPages } from "@/data/rcmExtraPages";
const SAMPLE = withExtraPages(demoHearingReport);

export const Route = createFileRoute("/_public/sample-report/hearing")({
  head: () => ({ meta: [
    { title: "Sample RCM & A/R Audit · UControl Billing" },
    { name: "description", content: "Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit." },
    { property: "og:title", content: "Sample RCM & A/R Audit · UControl Billing" },
    { property: "og:description", content: "Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <RcmReport report={SAMPLE} sample />,
});