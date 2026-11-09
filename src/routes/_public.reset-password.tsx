import { createFileRoute } from "@tanstack/react-router";
import { ResetPassword as Page } from "@/pages/public/Reset";

export const Route = createFileRoute("/_public/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password · REVLENS" },
      { name: "description", content: "REVLENS: Set a new password for your account." },
      { property: "og:title", content: "Choose a new password · REVLENS" },
      { property: "og:description", content: "REVLENS: Set a new password for your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
