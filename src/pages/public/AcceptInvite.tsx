import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Alert, Button, Field, Input, PasswordInput, Spinner } from "@/components/ui";
import { Turnstile, useTurnstileSiteKey } from "@/components/Turnstile";
import { PASSWORD_MIN_LENGTH, validNewPassword } from "@/lib/security-policy";

/** Teammate invitation: /accept-invite?token=... (token is checked on the server). */
export default function AcceptInvite() {
  const [q] = useSearchParams();
  const nav = useNavigate();
  const token = q.get("token") ?? "";
  const info = useAsync(
    () =>
      rpc<{ org_name: string; email: string; role: string } | null>("invitation_info", {
        p_token: token,
      }),
    [token],
  );
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const siteKey = useTurnstileSiteKey();
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!validNewPassword(pw)) return setErr("Use between 12 and 128 characters.");
    if (!info.data) return setErr("This invitation is unavailable.");
    if (siteKey && !captcha) return setErr("Please complete the security check.");
    setBusy(true);
    const check = await fetch("/api/signup-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: captcha }),
    })
      .then((r) => r.json() as Promise<{ ok?: boolean }>)
      .catch(() => ({ ok: false }));
    if (!check.ok) {
      setBusy(false);
      setCaptcha(null);
      setResetKey((n) => n + 1);
      return setErr("Please try again in a few minutes.");
    }
    const { data, error } = await supabase.auth.signUp({
      email: info.data.email,
      password: pw,
      options: {
        captchaToken: captcha ?? undefined,
        data: { invite_token: token, full_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/app`,
      },
    });
    setBusy(false);
    if (error) {
      setCaptcha(null);
      setResetKey((n) => n + 1);
      return setErr(errorText(error));
    }
    nav(data.session ? "/app" : "/login");
  };
  if (info.loading)
    return (
      <div className="mx-auto max-w-md p-16">
        <Spinner />
      </div>
    );
  if (!info.data)
    return (
      <div className="mx-auto max-w-md p-16">
        <Alert kind="error">
          This invitation is invalid or has expired. Ask the practice owner to invite you again.
        </Alert>
      </div>
    );
  return (
    <div className="auth-page">
      <h1 className="text-2xl">Join {info.data.org_name}</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">
        You were invited as{" "}
        {info.data.role === "practice_owner" ? "a practice owner" : "a team member"} (
        {info.data.email}).
      </p>
      <form onSubmit={submit} className="space-y-4">
        {err && <Alert kind="error">{err}</Alert>}
        <Field label="Your name">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Create a password" hint="At least 12 characters">
          <PasswordInput
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={128}
            required
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
        </Field>
        <Turnstile flow="invite" onToken={setCaptcha} resetKey={resetKey} />
        <Button
          type="submit"
          loading={busy}
          disabled={!!siteKey && !captcha}
          hint="Complete the security check"
          className="w-full"
        >
          Accept invitation
        </Button>
      </form>
    </div>
  );
}
