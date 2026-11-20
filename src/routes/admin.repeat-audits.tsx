import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/RepeatAudits";

export const Route = createFileRoute("/admin/repeat-audits")({
  head: () => ({
    meta: [
      { title: "Repeat free audits · REVCONTROL" },
      { name: "description", content: "REVCONTROL: review free audits held as possible repeats." },
      { property: "og:title", content: "Repeat free audits · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: review free audits held as possible repeats.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireInternal roles={["admin"]}>
      <Page />
    </RequireInternal>
  ),
});
