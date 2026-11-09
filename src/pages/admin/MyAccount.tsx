import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { PasswordSettings } from "@/components/settings/PasswordSettings";
import { TwoFactorCard } from "@/components/settings/TwoFactorCard";
import { ActiveSessions } from "@/components/security/ActiveSessions";

/** Staff (admin, coder, sales) account page: profile, password, two-step, sessions. */
export default function MyAccount() {
  const { ctx, refresh } = useAuth();
  const [name, setName] = useState(ctx?.full_name ?? "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!ctx || !name.trim()) return;
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: name.trim() })
      .eq("id", ctx.user_id);
    setBusy(false);
    if (error) return toast.error("Could not save your name. Please try again.");
    toast.success("Profile saved.");
    await refresh();
  };
  return (
    <div className="space-y-6">
      <PageHeader
        title="My account"
        subtitle="Your profile, password, two-step sign-in and sessions."
      />
      <Card title="Profile">
        <div className="flex flex-wrap items-end gap-3">
          <span className="admin-avatar" aria-hidden="true">
            {name.slice(0, 1) || "U"}
          </span>
          <div className="min-w-[240px] flex-1">
            <Field label="Full name">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
          <Button
            onClick={save}
            loading={busy}
            disabled={!name.trim()}
            hint="Enter your name to save"
          >
            Save
          </Button>
        </div>
        <p className="mt-2 text-sm text-ink-muted">
          Profile photos are not available yet; your initial is shown instead.
        </p>
      </Card>
      <PasswordSettings />
      <TwoFactorCard />
      <ActiveSessions />
      <Card title="Recent login history">
        <p className="text-sm text-ink-muted">
          Active sessions above show device and sign-in time. A full history with approximate
          location isn't recorded yet; raw IP addresses are never shown.
        </p>
      </Card>
    </div>
  );
}
