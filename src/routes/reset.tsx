import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { SiteHeader, fieldClass, labelClass, primaryBtn, friendlyAuthError } from "@/components/SiteHeader";

export const Route = createFileRoute("/reset")({
  head: () => ({
    meta: [
      { title: "Reset your password | RCM Audit Platform" },
      { name: "description", content: "Get a link to reset your RCM Audit Platform password." },
      { property: "og:title", content: "Reset your password | RCM Audit Platform" },
      { property: "og:description", content: "Get a link to reset your RCM Audit Platform password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    if (!email) return setError("Please enter your email.");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) return setError(friendlyAuthError(error.message));
    setSent(true);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-md px-5 py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Reset your password</h1>
        {sent ? (
          <p className="mt-6 text-lg text-muted-foreground">
            If an account exists for that email, we've sent a link to reset your password.
          </p>
        ) : (
          <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
            <div>
              <label htmlFor="email" className={labelClass}>Email</label>
              <input id="email" name="email" type="email" autoComplete="email" className={fieldClass} />
            </div>
            {error && <p role="alert" className="text-base text-destructive">{error}</p>}
            <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Sending…" : "Send reset link"}</button>
          </form>
        )}
        <Link to="/login" className="mt-6 inline-block text-base text-primary hover:underline">Back to log in</Link>
      </main>
    </div>
  );
}
