import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { errorText } from "@/lib/api";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";
import { PASSWORD_MIN_LENGTH, validNewPassword } from "@/lib/security-policy";
import { securityRequest } from "@/lib/security-client";
import { notifySecurityChange } from "@/lib/mfa-client";
import { Turnstile, useTurnstileSiteKey } from "@/components/Turnstile";

export function Reset() {
  const TURNSTILE_SITE_KEY = useTurnstileSiteKey();
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (TURNSTILE_SITE_KEY && !captcha) return setErr("Please complete the security check.");
    try {
      await securityRequest("reset", { email: email.trim(), token: captcha });
      setDone(true);
    } catch {
      setErr("Please try again later.");
      setCaptcha(null);
      setResetKey((n) => n + 1);
    }
  };
  return (
    <div className="auth-page">
      <h1 className="mb-6 text-2xl">Reset your password</h1>
      <form onSubmit={submit} className="space-y-4">
        {done ? (
          <Alert kind="success">If an account exists for {email}, we sent a reset link.</Alert>
        ) : (
          <>
            {err && <Alert kind="error">{err}</Alert>}
            <Field label="Email">
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Turnstile flow="reset" onToken={setCaptcha} resetKey={resetKey} />
            <Button
              type="submit"
              className="w-full"
              disabled={!!TURNSTILE_SITE_KEY && !captcha}
              hint="Complete the security check"
            >
              Send reset link
            </Button>
          </>
        )}
      </form>
    </div>
  );
}

/** Landing page of the reset / invite email link: set a new password. */
export function ResetPassword() {
  const nav = useNavigate();
  const { signOut } = useAuth();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needCode, setNeedCode] = useState(false);
  const [code, setCode] = useState("");
  const [linkOk, setLinkOk] = useState<boolean | null>(null);
  useEffect(() => {
    // The reset link signs the person in briefly; wait for that before showing the form.
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s) setLinkOk(true);
    });
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setLinkOk(!!data.session);
    }, 1200);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!validNewPassword(pw)) return setErr("Use between 12 and 128 characters.");
    setBusy(true);
    try {
      // Accounts with two-step sign-in must enter their 6-digit code before the password can change.
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
        if (!needCode) {
          setNeedCode(true);
          return setErr(null);
        }
        if (!/^\d{6}$/.test(code.trim())) {
          return setErr("Enter the 6-digit code from your authenticator app.");
        }
        const { data: f } = await supabase.auth.mfa.listFactors();
        const factor = f?.totp?.find((x) => x.status === "verified");
        if (!factor) {
          return setErr("No authenticator found on this account.");
        }
        const v = await supabase.auth.mfa.challengeAndVerify({
          factorId: factor.id,
          code: code.trim(),
        });
        if (v.error) {
          return setErr("That code didn't work. Check your app and try again.");
        }
      }
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) return setErr(errorText(error));
      await notifySecurityChange("password_changed").catch(() => null);
      await signOut().catch(() => null);
      nav("/login");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-page">
      <h1 className="mb-6 text-2xl">Choose a new password</h1>
      {linkOk === false ? (
        <div className="space-y-4">
          <Alert kind="error">
            This reset link has expired or was already used. Each link works once.
          </Alert>
          <Link to="/reset">Send me a new reset link</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {err && <Alert kind="error">{err}</Alert>}
          <Field label="New password" hint="At least 12 characters">
            <PasswordInput
              minLength={PASSWORD_MIN_LENGTH}
              maxLength={128}
              required
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          {needCode && (
            <Field
              label="6-digit code"
              hint="Your account uses two-step sign-in. Enter the code from your authenticator app."
            >
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
          )}
          <Button type="submit" loading={busy} className="w-full">
            Save password
          </Button>
        </form>
      )}
    </div>
  );
}
