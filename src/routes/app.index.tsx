import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fetchStatus, isComplete } from "@/lib/onboarding";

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
  | { status: "ready"; fullName: string; orgName: string }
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
      if ("status" in st && st.status && !isComplete(st.status)) {
        navigate({ to: "/app/onboarding", replace: true });
        return;
      }
      const { data: profile, error: pErr } = await supabase
        .from("profiles")
        .select("full_name, org_id")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (pErr) return setState({ status: "error", message: pErr.message });
      if (!profile) return setState({ status: "error", message: "We couldn't find your profile yet. Please try again in a moment." });

      let orgName = "";
      if (profile.org_id) {
        const { data: org, error: oErr } = await supabase
          .from("organizations")
          .select("name")
          .eq("id", profile.org_id)
          .maybeSingle();
        if (oErr) return setState({ status: "error", message: oErr.message });
        orgName = org?.name ?? "";
      }
      setState({ status: "ready", fullName: profile.full_name ?? "", orgName });
    })();
  }, [navigate]);

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <span className="text-lg font-semibold">RCM Audit <span className="text-primary">Platform</span></span>
          <button onClick={logout} className="rounded-md border border-input px-4 py-2 text-base font-medium hover:bg-accent">
            Logout
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-16">
        {state.status === "loading" && <p className="text-lg text-muted-foreground">Loading…</p>}
        {state.status === "error" && <p role="alert" className="text-lg text-destructive">{state.message}</p>}
        {state.status === "ready" && (
          <h1 className="text-3xl font-bold sm:text-4xl">
            Welcome, {state.fullName}{state.orgName ? ` — ${state.orgName}` : ""}
          </h1>
        )}
      </main>
    </div>
  );
}
