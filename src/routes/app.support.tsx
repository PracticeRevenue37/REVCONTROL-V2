import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { SupportDesk } from "@/components/support/SupportDesk";

export const Route = createFileRoute("/app/support")({
  head: () => ({
    meta: [
      { title: "Help & support · REVCONTROL" },
      { name: "description", content: "Ask the REVCONTROL team a question." },
      { property: "og:title", content: "Help & support · REVCONTROL" },
      { property: "og:description", content: "Ask the REVCONTROL team a question." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <div>
      <PageHeader
        title="Help & support"
        subtitle="Ask our team anything about your audit. We reply right here."
      />
      <SupportDesk staff={false} />
    </div>
  ),
});
