import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { Alert, Badge, Button, Card, Field, Input, Spinner } from "@/components/ui";
import { ensureStepUp } from "@/lib/security-client";
import { useAuth } from "@/lib/auth";
import { canTurnOffTwoStep } from "@/lib/mfa-policy";

/** Optional two-step sign-in with an authenticator app (6-digit code). */
export function TwoStepCard() {
  const { ctx } = useAuth();
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const load = async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setActiveId(data?.totp?.find((f) => f.status === "verified")?.id ?? null);
    setLoading(false);
  };
  useEffect(() => {
    void load();
  }, []);

  const start = async () => {
    setMsg(null);
    setBusy(true);
    try {
      await ensureStepUp();
    } catch {
      setBusy(false);
      setMsg({ kind: "error", text: "Please verify your identity again." });
      return;
    }
    const { data } = await supabase.auth.mfa.listFactors();
    for (const f of data?.all ?? [])
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const en = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Authenticator ${Date.now()}`,
    });
    setBusy(false);
    if (en.error) return setMsg({ kind: "error", text: errorText(en.error) });
    setSetup({ id: en.data.id, qr: en.data.totp.qr_code, secret: en.data.totp.secret });
  };

  const confirmCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!setup) return;
    if (!/^\d{6}$/.test(code.trim()))
      return setMsg({ kind: "error", text: "Enter the 6-digit code from your app." });
    setBusy(true);
    setMsg(null);
    const v = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.id, code: code.trim() });
    setBusy(false);
    if (v.error)
      return setMsg({
        kind: "error",
        text: "That code didn't work. Check your app and try again.",
      });
    setSetup(null);
    setCode("");
    setMsg({
      kind: "success",
      text: "Two-step sign-in is on. You'll be asked for a code each time you sign in.",
    });
    void load();
  };

  const turnOff = async () => {
    if (
      !activeId ||
      !confirm(
        "Turn off two-step sign-in? Your current authenticator code will stop working. If you turn it on again, delete the old entry in your app and scan the new QR code.",
      )
    )
      return;
    setBusy(true);
    setMsg(null);
    try {
      await ensureStepUp();
    } catch {
      setBusy(false);
      setMsg({ kind: "error", text: "Please verify your identity again." });
      return;
    }
    const r = await supabase.auth.mfa.unenroll({ factorId: activeId });
    setBusy(false);
    if (r.error) return setMsg({ kind: "error", text: errorText(r.error) });
    setMsg({ kind: "success", text: "Two-step sign-in is off." });
    void load();
  };

  return (
    <Card
      title="Two-step sign-in"
      subtitle="Use an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password) to add a 6-digit code at sign-in"
    >
      {loading ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <p className="text-sm">
            Status: {activeId ? <Badge tone="green">On</Badge> : <Badge tone="gray">Off</Badge>}
          </p>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          {!activeId && !setup && (
            <Button onClick={start} loading={busy}>
              Turn on two-step sign-in
            </Button>
          )}
          {setup && (
            <form onSubmit={confirmCode} className="max-w-sm space-y-3">
              <p className="text-sm">1. Scan this code with your authenticator app:</p>
              <img
                src={setup.qr}
                alt="Authenticator QR code"
                className="h-44 w-44 rounded bg-white p-2"
              />
              <p className="break-all text-xs text-slate-600">
                Can't scan? Enter this key: <span className="font-mono">{setup.secret}</span>
              </p>
              <p className="text-sm">2. Type the 6-digit code it shows:</p>
              <Field label="6-digit code">
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </Field>
              <div className="flex gap-2">
                <Button type="submit" loading={busy}>
                  Confirm and turn on
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSetup(null);
                    setCode("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
          {activeId &&
            (canTurnOffTwoStep(ctx?.role, ctx?.mfa_required !== false) ? (
              <Button variant="danger" onClick={turnOff} loading={busy}>
                Turn off
              </Button>
            ) : (
              <p className="text-sm">
                Two-step sign-in is required for staff accounts and can't be turned off.
              </p>
            ))}
        </div>
      )}
    </Card>
  );
}
