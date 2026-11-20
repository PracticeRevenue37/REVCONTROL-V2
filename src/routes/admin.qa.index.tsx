import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/QaQueue";

export const Route = createFileRoute("/admin/qa/")({
  head: () => ({
    meta: [
      { title: "QA queue · REVCONTROL" },
      { name: "description", content: "REVCONTROL: QA queue for internal staff." },
      { property: "og:title", content: "QA queue · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: QA queue for internal staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireInternal roles={["coder", "admin"]}>
      <Page />
    </RequireInternal>
  ),
});
