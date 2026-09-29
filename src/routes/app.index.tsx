import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { fetchStatus, isComplete } from "@/lib/onboarding";
import { AppShell, btn, btnOutline } from "@/components/onboarding/ui";

export const Route = createFileRoute("/app/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  head: () => ({
    meta: [
      { title: "Your dashboard | RCM Audit Platform" },
      { name: "description", content: "Your RCM Audit Platform dashboard." },
      { property: "og:title", content: "Your dashboard | RCM Audit Platform" },
      { property: "og:description", content: "Your RCM Audit Platform dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AppHome,
});

type State =
  | { status: "loading" }
  | { status: "ready"; fullName: string; orgName: string; setupDone: boolean | null; total: number; ready: number }
  | { status: "error"; message: string };

function AppHome() {
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    (async () => {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userData.user) {
        navigate({ to: "/login", replace: true });
        return;
      }
      const st = await fetchStatus();
      const setupDone = "status" in st && st.status ? isComplete(st.status) : null;
      const { data: profile, error: pErr } = await supabase
        .from("profiles")
        .select("full_name, org_id")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (pErr) return setState({ status: "error", message: pErr.message });
      if (!profile) return setState({ status: "error", message: "We couldn't find your profile yet. Please try again in a moment." });

      let orgName = "";
      let total = 0;
      let ready = 0;
      if (profile.org_id) {
        const [{ data: org, error: oErr }, all, parsed] = await Promise.all([
          supabase.from("organizations").select("name").eq("id", profile.org_id).maybeSingle(),
          supabase.from("files").select("id", { count: "exact", head: true }).eq("org_id", profile.org_id),
          supabase.from("files").select("id", { count: "exact", head: true }).eq("org_id", profile.org_id).eq("status", "parsed"),
        ]);
        if (oErr) return setState({ status: "error", message: oErr.message });
        orgName = org?.name ?? "";
        total = all.count ?? 0;
        ready = parsed.count ?? 0;
      }
      setState({ status: "ready", fullName: profile.full_name ?? "", orgName, setupDone, total, ready });
    })();
  }, [navigate]);

  return (
    <AppShell>
      {state.status === "loading" && <p className="text-lg text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert" className="text-lg text-destructive">{state.message}</p>}
      {state.status === "ready" && (
        <>
          <h1 className="text-3xl font-bold sm:text-4xl">
            Welcome, {state.fullName}{state.orgName ? ` — ${state.orgName}` : ""}
          </h1>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            <Card title="Practice setup">
              <p className={`text-2xl font-bold ${state.setupDone ? "text-primary" : "text-foreground"}`}>
                {state.setupDone === null ? "Unknown" : state.setupDone ? "Complete" : "Incomplete"}
              </p>
              <Link to="/app/onboarding" className={`${btnOutline} mt-auto`}>Open practice setup</Link>
            </Card>
            <Card title="Files">
              <p className="text-2xl font-bold">{(state.total ?? 0).toLocaleString()} uploaded</p>
              <p className="text-muted-foreground">{(state.ready ?? 0).toLocaleString()} Ready</p>
              <Link to="/app/upload" className={`${btnOutline} mt-auto`}>Open upload center</Link>
            </Card>
            <Card title="Audit">
              <p className="text-muted-foreground">Run your audit once the 3 required files are Ready</p>
              <Link to="/app/audits" className={`${btn} mt-auto`}>Open audits</Link>
            </Card>
          </div>
        </>
      )}
    </AppShell>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
