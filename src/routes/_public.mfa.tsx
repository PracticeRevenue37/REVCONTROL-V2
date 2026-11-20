import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/layout/Guards";
import Page from "@/pages/public/Mfa";

export const Route = createFileRoute("/_public/mfa")({
  head: () => ({
    meta: [
      { title: "Two-step verification · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Verify your sign-in with a second step." },
      { property: "og:title", content: "Two-step verification · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Verify your sign-in with a second step." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Page />
    </RequireAuth>
  ),
});
