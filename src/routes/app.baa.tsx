import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { useOrgContext } from "@/lib/onboarding";
import { AppShell, ErrorMsg } from "@/components/onboarding/ui";
import { BaaPanel } from "@/components/onboarding/BaaPanel";

const TITLE = "Business Associate Agreement | RCM Audit Platform";
const DESC = "Review and sign the Business Associate Agreement for your practice.";

export const Route = createFileRoute("/app/baa")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BaaPage,
});

function BaaPage() {
  const ctx = useOrgContext();
  return (
    <AppShell>
      <Link to="/app/onboarding" className="text-base font-medium text-primary hover:underline">← Back to setup</Link>
      <h1 className="mb-6 mt-4 text-3xl font-bold">Business Associate Agreement</h1>
      {ctx.state === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {ctx.state === "error" && <ErrorMsg msg={ctx.message} />}
      {ctx.state === "ready" && <BaaPanel orgId={ctx.orgId} canEdit={ctx.canEdit} />}
    </AppShell>
  );
}
