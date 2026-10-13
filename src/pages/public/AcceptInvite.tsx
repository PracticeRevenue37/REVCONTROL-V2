import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Alert, Button, Field, Input, Spinner } from "@/components/ui";
import { PASSWORD_MIN_LENGTH, validNewPassword } from "@/lib/security-policy";

/** Teammate invitation: /accept-invite?token=... (token is checked on the server). */
export default function AcceptInvite() {
  const [q] = useSearchParams();
  const nav = useNavigate();
  const token = q.get("token") ?? "";
  const info = useAsync(() => rpc<{ org_name: string; email: string; role: string } | null>("invitation_info", { p_token: token }), [token]);
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null);
    if (!validNewPassword(pw)) return setErr("Use between 12 and 128 characters.");
    if (!info.data) return setErr('This invitation is unavailable.');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({ email: info.data.email, password: pw,
      options: { data: { invite_token: token, full_name: name.trim() }, emailRedirectTo: `${window.location.origin}/app` } });
    setBusy(false);
    if (error) return setErr(errorText(error));
    nav(data.session ? "/app" : "/login");
  };
  if (info.loading) return <div className="mx-auto max-w-md p-16"><Spinner /></div>;
  if (!info.data) return <div className="mx-auto max-w-md p-16"><Alert kind="error">This invitation is invalid or has expired. Ask the practice owner to invite you again.</Alert></div>;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl">Join {info.data.org_name}</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">You were invited as {info.data.role === "practice_owner" ? "a practice owner" : "a team member"} ({info.data.email}).</p>
      <form onSubmit={submit} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {err && <Alert kind="error">{err}</Alert>}
        <Field label="Your name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Create a password" hint="At least 12 characters"><Input type="password" minLength={PASSWORD_MIN_LENGTH} maxLength={128} required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Button type="submit" loading={busy} className="w-full">Accept invitation</Button>
      </form>
    </div>
  );
}
