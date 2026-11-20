import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/Users";

export const Route = createFileRoute("/admin/users")({
  head: () => ({
    meta: [
      { title: "Users · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Users for internal staff." },
      { property: "og:title", content: "Users · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Users for internal staff." },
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
