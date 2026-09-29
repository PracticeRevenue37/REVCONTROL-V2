import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { SiteHeader, fieldClass, labelClass, primaryBtn, friendlyAuthError } from "@/components/SiteHeader";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Choose a new password | RCM Audit Platform" },
      { name: "description", content: "Set a new password for your RCM Audit Platform account." },
      { property: "og:title", content: "Choose a new password | RCM Audit Platform" },
      { property: "og:description", content: "Set a new password for your RCM Audit Platform account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(friendlyAuthError(error.message));
    navigate({ to: "/app" });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-md px-5 py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Choose a new password</h1>
        <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
          <div>
            <label htmlFor="password" className={labelClass}>New password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" className={fieldClass} />
          </div>
          {error && <p role="alert" className="text-base text-destructive">{error}</p>}
          <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Saving…" : "Save new password"}</button>
        </form>
      </main>
    </div>
  );
}
