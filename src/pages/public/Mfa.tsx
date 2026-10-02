import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { isInternal, useAuth } from "@/lib/auth";
import { Alert, Button, Field, Input, Spinner } from "@/components/ui";

/** MFA for internal roles (PRD 5, 13.2): enroll an authenticator app once, then verify at each sign-in. */
export default function Mfa() {
  const nav = useNavigate();
  const { ctx, refresh, signOut } = useAuth();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.mfa.listFactors();
      const verified = data?.totp?.find((f) => f.status === "verified");
      if (verified) { setFactorId(verified.id); return; }
      for (const f of data?.all ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      const en = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${Date.now()}` });
      if (en.error) { setErr(errorText(en.error)); return; }
      setFactorId(en.data.id); setQr(en.data.totp.qr_code); setSecret(en.data.totp.secret);
    })();
  }, []);

  const home = isInternal(ctx?.role) ? "/admin" : "/app";
  useEffect(() => { if (ctx?.aal === "aal2") nav(home, { replace: true }); }, [ctx?.aal, nav, home]);

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true); setErr(null);
    const ch = await supabase.auth.mfa.challenge({ factorId });
    if (ch.error) { setBusy(false); return setErr(errorText(ch.error)); }
    const v = await supabase.auth.mfa.verify({ factorId, challengeId: ch.data.id, code: code.trim() });
    setBusy(false);
    if (v.error) return setErr(errorText(v.error));
    await refresh();
    nav(home, { replace: true });
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl">Two-step verification</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">{isInternal(ctx?.role) ? "Internal staff must use an authenticator app to access practice data." : "Enter the 6-digit code from your authenticator app."}</p>
      <form onSubmit={verify} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {err && <Alert kind="error">{err}</Alert>}
        {!factorId && !err && <Spinner />}
        {qr && (
          <div className="text-sm">
            <p>Scan this code with Google Authenticator, Microsoft Authenticator or 1Password:</p>
            <img src={qr} alt="Authenticator QR code" className="mx-auto my-3 h-44 w-44" />
            <p className="break-all text-xs text-slate-500">Or enter this key: {secret}</p>
          </div>
        )}
        {factorId && <Field label="6-digit code"><Input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></Field>}
        <Button type="submit" loading={busy} disabled={!factorId} className="w-full">Verify</Button>
        <button type="button" className="w-full text-sm text-slate-500 hover:underline" onClick={async () => { await signOut(); nav("/login"); }}>Sign out</button>
      </form>
    </div>
  );
}
