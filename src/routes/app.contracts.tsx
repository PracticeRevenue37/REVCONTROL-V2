import { createFileRoute } from "@tanstack/react-router";
import PracticeContracts from "@/pages/portal/Contracts";
const title = "Payer contracts · REVCONTROL",
  description =
    "REVCONTROL contract expected allowances, contractual variance and Medicare benchmarks.";
export const Route = createFileRoute("/app/contracts")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PracticeContracts,
});
