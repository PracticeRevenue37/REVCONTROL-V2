import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import { PageHeader } from "@/components/ui";
import { SupportDesk } from "@/components/support/SupportDesk";

export const Route = createFileRoute("/admin/support")({
  head: () => ({
    meta: [
      { title: "Support inbox · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Practice questions for internal staff." },
      { property: "og:title", content: "Support inbox · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Practice questions for internal staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireInternal roles={["admin"]}>
      <PageHeader
        title="Support inbox"
        subtitle="Questions from practices. Reply here and the practice sees it in their portal."
      />
      <SupportDesk staff />
    </RequireInternal>
  ),
});
