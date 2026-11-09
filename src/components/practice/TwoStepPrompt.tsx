import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { LinkButton } from "@/components/ui";

/** Practice owners without two-step sign-in see a clear prompt to turn it on (PRD 13.2). */
export function TwoStepPrompt() {
  const { ctx } = useAuth();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (ctx?.role !== "practice_owner") return;
    let live = true;
    supabase.auth.mfa.listFactors().then(({ data }) => {
      if (live) setShow(!(data?.totp ?? []).some((f) => f.status === "verified"));
    });
    return () => {
      live = false;
    };
  }, [ctx?.role]);
  if (!show) return null;
  return (
    <section
      role="status"
      className="dash-panel mb-4 flex flex-wrap items-center justify-between gap-3 p-4"
    >
      <div className="flex items-start gap-3">
        <ShieldCheck size={22} aria-hidden="true" />
        <div>
          <strong>Protect your practice with two-step sign-in</strong>
          <p className="text-sm">
            You own this account. Add an authenticator app so a stolen password alone can't open
            your billing data. It takes about 2 minutes.
          </p>
        </div>
      </div>
      <LinkButton to="/app/settings">Turn on two-step sign-in</LinkButton>
    </section>
  );
}
