import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { SiteHeader, fieldClass, labelClass, primaryBtn, friendlyAuthError } from "@/components/SiteHeader";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Log in | RCM Audit Platform" },
      { name: "description", content: "Log in to your RCM Audit Platform account." },
      { property: "og:title", content: "Log in | RCM Audit Platform" },
      { property: "og:description", content: "Log in to your RCM Audit Platform account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    if (!email || !password) return setError("Please enter your email and password.");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError(friendlyAuthError(error.message));
    navigate({ to: "/app" });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-md px-5 py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Log in</h1>
        <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
          <div>
            <label htmlFor="email" className={labelClass}>Email</label>
            <input id="email" name="email" type="email" autoComplete="email" className={fieldClass} />
          </div>
          <div>
            <label htmlFor="password" className={labelClass}>Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" className={fieldClass} />
          </div>
          {error && <p role="alert" className="text-base text-destructive">{error}</p>}
          <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Logging in…" : "Log in"}</button>
        </form>
        <div className="mt-6 flex flex-col gap-2 text-base">
          <Link to="/reset" className="text-primary hover:underline">Forgot your password?</Link>
          <span className="text-muted-foreground">
            New here? <Link to="/free-audit" className="text-primary hover:underline">Get your free audit</Link>
          </span>
        </div>
      </main>
    </div>
  );
}
