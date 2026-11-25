import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import { isInternal, useAuth, type Role } from "@/lib/auth";
import { Navigate } from "@/lib/router-compat";
import { Spinner } from "@/components/ui";
import Page from "@/pages/public/Home";

export function homeGateState(auth: {
  loading: boolean;
  session: unknown;
  ctx: { role: Role } | null;
}): { view: "loading" } | { view: "redirect"; to: "/admin" | "/app" } | { view: "home" } {
  if (auth.loading) return { view: "loading" };
  if (auth.session && auth.ctx)
    return { view: "redirect", to: isInternal(auth.ctx.role) ? "/admin" : "/app" };
  return { view: "home" };
}

function HomeRoute() {
  const auth = useAuth();
  const state = homeGateState(auth);
  if (state.view === "loading") return <Spinner label="Checking your session..." />;
  if (state.view === "redirect") {
    return (
      <>
        <Navigate to={state.to} replace />
        <Spinner label="Opening your workspace..." />
      </>
    );
  }
  return <Page />;
}

export const Route = createFileRoute("/_public/")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/") }],
    meta: [
      { title: "REVCONTROL — Find the Revenue Your Claims Leave Behind" },
      {
        name: "description",
        content:
          "REVCONTROL: Upload your practice's billing reports and get a free, scored revenue cycle audit.",
      },
      { property: "og:title", content: "REVCONTROL — Find the Revenue Your Claims Leave Behind" },
      {
        property: "og:description",
        content:
          "REVCONTROL: Upload your practice's billing reports and get a free, scored revenue cycle audit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HomeRoute,
});
