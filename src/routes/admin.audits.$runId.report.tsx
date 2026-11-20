import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/admin/AdminReport";

export const Route = createFileRoute("/admin/audits/$runId/report")({
  head: () => ({
    meta: [
      { title: "Audit report (admin) · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Audit report (admin) for internal staff." },
      { property: "og:title", content: "Audit report (admin) · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Audit report (admin) for internal staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
