import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/PlanSettings";

export const Route = createFileRoute("/admin/plans")({
  head: () => ({
    meta: [
      { title: "Plans & limits · REVCONTROL" },
      { name: "description", content: "REVCONTROL: set plan prices, limits and features." },
      { property: "og:title", content: "Plans & limits · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: set plan prices, limits and features." },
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
