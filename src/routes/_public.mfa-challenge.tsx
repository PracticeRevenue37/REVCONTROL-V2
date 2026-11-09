import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_public/mfa-challenge")({
  head: () => ({
    meta: [
      { title: "Two-step check · REVLENS" },
      { name: "description", content: "REVLENS: Enter your authenticator code to continue." },
      { property: "og:title", content: "Two-step check · REVLENS" },
      {
        property: "og:description",
        content: "REVLENS: Enter your authenticator code to continue.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/mfa", replace: true });
  },
});
