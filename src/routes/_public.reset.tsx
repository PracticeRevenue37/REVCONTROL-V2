import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import { Reset as Page } from "@/pages/public/Reset";

export const Route = createFileRoute("/_public/reset")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/reset") }],
    meta: [
      { title: "Reset password · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Request a password reset link." },
      { property: "og:title", content: "Reset password · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Request a password reset link." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
