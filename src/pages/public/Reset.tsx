import { useState, type FormEvent } from "react";
import { useNavigate } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { Alert, Button, Field, Input } from "@/components/ui";

export function Reset() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    if (error) setErr(errorText(error)); else setDone(true);
  };
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-6 text-2xl">Reset your password</h1>
      <form onSubmit={submit} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {done ? <Alert kind="success">If an account exists for {email}, we sent a reset link.</Alert> : <>
          {err && <Alert kind="error">{err}</Alert>}
          <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" className="w-full">Send reset link</Button></>}
      </form>
    </div>
  );
}

/** Landing page of the reset / invite email link: set a new password. */
export function ResetPassword() {
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needCode, setNeedCode] = useState(false);
  const [code, setCode] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null);
    if (pw.length < 10) return setErr("Use at least 10 characters.");
    setBusy(true);
    // Accounts with two-step sign-in must enter their 6-digit code before the password can change.
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      if (!needCode) { setBusy(false); setNeedCode(true); return setErr(null); }
      if (!/^\d{6}$/.test(code.trim())) { setBusy(false); return setErr("Enter the 6-digit code from your authenticator app."); }
      const { data: f } = await supabase.auth.mfa.listFactors();
      const factor = f?.totp?.find((x) => x.status === "verified");
      if (!factor) { setBusy(false); return setErr("No authenticator found on this account."); }
      const v = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
      if (v.error) { setBusy(false); return setErr("That code didn't work. Check your app and try again."); }
    }
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(errorText(error));
    await supabase.auth.signOut();
    nav("/login");
  };
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-6 text-2xl">Choose a new password</h1>
      <form onSubmit={submit} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {err && <Alert kind="error">{err}</Alert>}
        <Field label="New password" hint="At least 10 characters"><Input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        {needCode && <Field label="6-digit code" hint="Your account uses two-step sign-in. Enter the code from your authenticator app."><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></Field>}
        <Button type="submit" loading={busy} className="w-full">Save password</Button>
      </form>
    </div>
  );
}
