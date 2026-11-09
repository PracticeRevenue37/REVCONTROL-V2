import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/MyAccount";

export const Route = createFileRoute("/admin/account")({
  head: () => ({
    meta: [
      { title: "My account · REVLENS" },
      {
        name: "description",
        content: "REVLENS: Staff profile, password, two-step sign-in and sessions.",
      },
      { property: "og:title", content: "My account · REVLENS" },
      {
        property: "og:description",
        content: "REVLENS: Staff profile, password, two-step sign-in and sessions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireInternal>
      <Page />
    </RequireInternal>
  ),
});
