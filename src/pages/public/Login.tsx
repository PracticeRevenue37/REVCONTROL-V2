import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { isInternal, useAuth } from "@/lib/auth";
import { Alert, Button, Field, Input } from "@/components/ui";

export default function Login() {
  const nav = useNavigate();
  const [q] = useSearchParams();
  const { session, ctx, refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(() => { const r = sessionStorage.getItem("signout_reason"); sessionStorage.removeItem("signout_reason"); return r; });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session && ctx) nav(q.get("next") ?? (isInternal(ctx.role) ? "/admin" : "/app"), { replace: true });
  }, [session, ctx, nav, q]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setErr(errorText(error));
    await refresh();
  };
  const magic = async () => {
    if (!email) return setErr("Enter your email first.");
    setErr(null); setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/login` } });
    setBusy(false);
    if (error) setErr(errorText(error)); else setInfo(`We sent a sign-in link to ${email}.`);
  };
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl">Log in</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">New here? <Link to="/free-audit">Start your free audit</Link></p>
      <form onSubmit={submit} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {info && <Alert kind="info">{info}</Alert>}
        {err && <Alert kind="error">{err}</Alert>}
        <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
        <Field label="Password"><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
        <Button type="submit" loading={busy} className="w-full">Log in</Button>
        <div className="flex justify-between text-sm">
          <button type="button" onClick={magic} className="text-brand-700 hover:underline">Email me a sign-in link</button>
          <Link to="/reset">Forgot password?</Link>
        </div>
      </form>
    </div>
  );
}
