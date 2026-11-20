import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Questionnaire";

export const Route = createFileRoute("/app/questionnaire")({
  head: () => ({
    meta: [
      { title: "Questionnaire · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Questionnaire in your audit portal." },
      { property: "og:title", content: "Questionnaire · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Questionnaire in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
