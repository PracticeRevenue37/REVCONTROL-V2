import { useEffect, useState, type FormEvent } from "react";
import { needsCodeScreen } from "@/lib/mfa-policy";
import { Link, useNavigate, useSearchParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { isInternal, useAuth } from "@/lib/auth";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";
import { Turnstile, useTurnstileSiteKey } from "@/components/Turnstile";
import { securityRequest } from "@/lib/security-client";
import { LOCKED_MESSAGE, formatWait, waitMessage } from "@/lib/security-policy";

export default function Login() {
  const nav = useNavigate();
  const [q] = useSearchParams();
  const { session, ctx, refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const TURNSTILE_SITE_KEY = useTurnstileSiteKey();
  const captchaRequired = !!TURNSTILE_SITE_KEY;
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [ssoAvailable, setSsoAvailable] = useState(false);
  useEffect(() => {
    fetch("/api/public/sso-available")
      .then((r) => r.json() as Promise<{ sso?: boolean }>)
      .then((d) => setSsoAvailable(!!d.sso))
      .catch(() => {});
  }, []);
  const [retryAt, setRetryAt] = useState(0);
  const [locked, setLocked] = useState(false);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const r = sessionStorage.getItem("signout_reason");
    sessionStorage.removeItem("signout_reason");
    setInfo(r);
    const id = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const [busy, setBusy] = useState(false);
  const sso = async () => {
    const domain = email.trim().split("@")[1];
    if (!domain) return setErr("Enter your company email first.");
    setErr(null);
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithSSO({
        domain,
        options: {
          redirectTo: `${window.location.origin}/login`,
          captchaToken: captcha ?? undefined,
        },
      });
      if (error || !data?.url) {
        setErr("Company sign-in is not configured for this domain. Contact your REVCONTROL contact.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setErr("Company sign-in is temporarily unavailable.");
    } finally {
      setBusy(false);
      setCaptcha(null);
      setResetKey((n) => n + 1);
    }
  };

  useEffect(() => {
    if (!session || !ctx) return;
    let next = q.get("next");
    // Unwrap a stacked "/login?next=/login?next=..." so sign-in lands on the real page.
    while (next?.startsWith("/login"))
      next = new URLSearchParams(next.split("?")[1] ?? "").get("next");
    const destination =
      next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
        ? next
        : isInternal(ctx.role)
          ? "/admin"
          : "/app";
    // Send to the code screen only when this account has two-step verification turned on
    // (a verified authenticator exists — enabled by the user in Settings, or enrolled staff).
    void (async () => {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (needsCodeScreen(ctx.role, aal, ctx.mfa_required !== false)) {
        nav(next ? `/mfa?next=${encodeURIComponent(destination)}` : "/mfa", { replace: true });
      } else {
        nav(destination, { replace: true });
      }
    })();
  }, [session, ctx, nav, q]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const response = await fetch("/api/public/auth-security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", email: email.trim(), password, token: captcha }),
      });
      const result = await response.json();
      if (!response.ok || !result.session) {
        // Wait/lock text is built on this page from the same seconds as the countdown, so they always match.
        if (result.locked) {
          setLocked(true);
          setErr(null);
          return;
        }
        if (result.retry_after) {
          setRetryAt(Date.now() + result.retry_after * 1000);
          setErr(null);
          return;
        }
        setErr(result.error ?? "Sign-in unsuccessful. Please try again.");
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      if (error) return setErr("Could not complete sign-in. Please try again.");
      await refresh();
    } catch {
      setErr("Sign-in is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
      setCaptcha(null);
      setResetKey((n) => n + 1);
    }
  };
  const magic = async () => {
    if (!email) return setErr("Enter your email first.");
    setErr(null);
    setBusy(true);
    if (captchaRequired && !captcha) {
      setBusy(false);
      return setErr("Please complete the security check.");
    }
    try {
      await securityRequest("magic", { email: email.trim(), token: captcha });
      setInfo("If an account exists, a sign-in link has been sent.");
    } catch {
      setErr("Please try again later.");
    } finally {
      setBusy(false);
      setCaptcha(null);
      setResetKey((n) => n + 1);
    }
  };
  return (
    <div className="auth-page">
      <h1 className="text-2xl">Log in</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">
        New here? <Link to="/free-audit">Start your free audit</Link>
      </p>
      <form onSubmit={submit} className="space-y-4">
        {info && <Alert kind="info">{info}</Alert>}
        {err && <Alert kind="error">{err}</Alert>}
        <Field label="Email">
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setLocked(false);
              setRetryAt(0);
            }}
            autoComplete="email"
          />
        </Field>
        <Field label="Password">
          <PasswordInput
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </Field>
        {captchaRequired && (
          <Turnstile flow="login" onToken={setCaptcha} resetKey={resetKey} fallbackHref="/login" />
        )}
        {(locked || retryAt > clock) && (
          <Alert
            kind="warning"
            title={locked ? LOCKED_MESSAGE : waitMessage((retryAt - clock) / 1000)}
          >
            {!locked && (
              <p role="timer" aria-live="off">
                Try again in{" "}
                <strong className="tabular">{formatWait((retryAt - clock) / 1000)}</strong>
              </p>
            )}
            <p className="mt-2">
              Next step: <Link to="/reset">Forgot password?</Link> or use "Email me a sign-in link"
              below.
            </p>
          </Alert>
        )}
        <Button
          type="submit"
          loading={busy}
          disabled={locked || retryAt > clock || (captchaRequired && !captcha)}
          hint={
            locked
              ? "Account locked – ask an admin to unlock"
              : retryAt > clock
                ? "Too many tries – please wait"
                : "Complete the security check"
          }
          className="w-full"
        >
          Log in
        </Button>
        {ssoAvailable && (
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            disabled={busy || (captchaRequired && !captcha)}
            hint={busy ? undefined : "Complete the security check"}
            onClick={() => void sso()}
          >
            Company single sign-on
          </Button>
        )}
        <div className="flex justify-between text-sm">
          <Button type="button" variant="ghost" disabled={busy} onClick={magic}>
            Email me a sign-in link
          </Button>
          <Link to="/reset">Forgot password?</Link>
        </div>
      </form>
    </div>
  );
}
