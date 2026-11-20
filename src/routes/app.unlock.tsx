import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { UnlockMore } from "@/components/practice/UnlockMore";

export const Route = createFileRoute("/app/unlock")({
  head: () => ({
    meta: [
      { title: "Unlock more · REVCONTROL" },
      {
        name: "description",
        content:
          "REVCONTROL Monitoring: appeals, recovery, trends, alerts, claim scrubber and payer contracts.",
      },
      { property: "og:title", content: "Unlock more · REVCONTROL" },
      {
        property: "og:description",
        content:
          "REVCONTROL Monitoring: appeals, recovery, trends, alerts, claim scrubber and payer contracts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <div>
      <PageHeader
        title="Unlock more"
        subtitle="Tools that help you win back and keep more revenue."
      />
      <UnlockMore />
    </div>
  ),
});
