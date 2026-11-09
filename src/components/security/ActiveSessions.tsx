import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Alert, Badge, Button, Card, Loadable } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { ensureStepUp } from "@/lib/security-client";
type SessionRow = {
  session_id: string;
  started_at: string;
  last_seen: string | null;
  current_session: boolean;
  device: string;
};
export function ActiveSessions() {
  const sessions = useAsync(() => rpc<SessionRow[]>("security_active_sessions"), []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const revoke = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await rpc("security_revoke_other_sessions");
      const { error } = await supabase.auth.signOut({ scope: "others" });
      if (error) throw error;
      setMessage("Other devices have been signed out.");
      sessions.reload(true);
    } catch {
      setMessage("Could not finish signing out other devices. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const revokeAll = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await ensureStepUp();
      await rpc("security_revoke_all_sessions");
      await supabase.auth.signOut({ scope: "global" });
      window.location.assign("/login");
    } catch {
      setMessage("Could not sign out of all devices. Please try again.");
      setBusy(false);
    }
  };
  return (
    <Card
      title="Active sessions"
      subtitle="Sessions expire after 12 hours. Inactivity limits still apply."
    >
      <Loadable state={sessions}>
        {(rows) => (
          <ul className="mb-4 space-y-3">
            {rows.map((row) => (
              <li
                key={row.session_id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2"
              >
                <div>
                  <strong>{row.device}</strong>
                  <p className="text-sm text-ink-muted">
                    Signed in {dateTime(row.started_at)} · Last seen{" "}
                    {dateTime(row.last_seen ?? row.started_at)}
                  </p>
                </div>
                {row.current_session && <Badge tone="blue">This device</Badge>}
              </li>
            ))}
          </ul>
        )}
      </Loadable>
      {message && <Alert kind="info">{message}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" loading={busy} onClick={revoke}>
          Sign out all other devices
        </Button>
        <Button variant="danger" loading={busy} onClick={revokeAll}>
          Sign out of all devices
        </Button>
      </div>
    </Card>
  );
}
