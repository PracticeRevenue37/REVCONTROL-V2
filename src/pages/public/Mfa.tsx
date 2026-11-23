import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { isInternal, useAuth, type Role } from "@/lib/auth";
import { qrSrc } from "@/lib/mfa-policy";
import {
  clearPendingSetup,
  getPendingSetup,
  mfaRequest,
  notifySecurityChange,
  savePendingSetup,
} from "@/lib/mfa-client";
import { CodeBoxes, RecoveryCodesView } from "@/components/settings/TwoFactorCard";
import { Alert, Button, Field, Input, Spinner } from "@/components/ui";

type Setup = { id: string; qr: string; secret: string };

/** Sign-in code screen. Staff without an authenticator set it up here (PRD 13.2). */
export default function Mfa() {
  const nav = useNavigate();
  const [q] = useSearchParams();
  const { ctx, refresh, signOut } = useAuth();
  const rawNext = q.get("next");
  const safeNext =
    rawNext?.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("\\") &&
    !rawNext.startsWith("/login") &&
    !rawNext.startsWith("/mfa")
      ? rawNext
      : null;
  const [factorId, setFactorId] = useState<string | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);
  const [recovery, setRecovery] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user?.id) return;
      const { data } = await supabase.auth.mfa.listFactors();
      const verified = data?.totp?.find((f) => f.status === "verified");
      if (verified) {
        setSetup(null);
        setFactorId(verified.id);
        return;
      }
      const { data: c } = await supabase.rpc("my_context");
      const role = (c as { role?: Role } | null)?.role;
      // Practice users turn two-step on from Settings; only staff set it up at sign-in.
      if (!isInternal(role)) {
        nav(safeNext?.startsWith("/app") ? safeNext : "/app", { replace: true });
        return;
      }
      const all = data?.all ?? [];
      const pending = await getPendingSetup();
      if (pending && all.some((f) => f.id === pending.id && f.status !== "verified")) {
        setSetup(pending);
        setFactorId(pending.id);
        return;
      }
      for (const f of all)
        if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      const en = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Authenticator ${Date.now()}`,
      });
      if (en.error) {
        setErr("We could not start setup. Please refresh and try again.");
        return;
      }
      const next = { id: en.data.id, qr: en.data.totp.qr_code, secret: en.data.totp.secret };
      await savePendingSetup(next);
      setSetup(next);
      setFactorId(next.id);
    })();
  }, [nav, round]);

  const home = safeNext ?? (isInternal(ctx?.role) ? "/admin" : "/app");
  useEffect(() => {
    if (ctx?.aal === "aal2" && !codes) nav(home, { replace: true });
  }, [ctx?.aal, nav, home, codes]);

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!factorId) return;
    if (!/^\d{6}$/.test(code.trim()))
      return setErr("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setErr(null);
    const ch = await supabase.auth.mfa.challenge({ factorId });
    const v = ch.error
      ? ch
      : await supabase.auth.mfa.verify({ factorId, challengeId: ch.data.id, code: code.trim() });
    if (v.error) {
      setBusy(false);
      return setErr("That code didn't work. Check your app and try again.");
    }
    if (setup) {
      void clearPendingSetup();
      void notifySecurityChange("enabled");
      try {
        setCodes(
          (await mfaRequest<{ codes: string[] }>("recovery_generate", { fresh: true })).codes,
        );
        setBusy(false);
        return;
      } catch {
        /* codes can be created later in settings */
      }
    }
    setBusy(false);
    await refresh();
    nav(home, { replace: true });
  };

  const redeem = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await mfaRequest<{ setup_required: boolean }>("recovery_use", { code: recovery });
      await supabase.auth.refreshSession();
      setUseRecovery(false);
      setRecovery("");
      setCode("");
      if (r.setup_required) {
        setFactorId(null);
        setRound((n) => n + 1);
      } else {
        await refresh();
        nav(home, { replace: true });
      }
    } catch (x) {
      setErr(x instanceof Error ? x.message : "That recovery code didn't work.");
    } finally {
      setBusy(false);
    }
  };

  if (codes)
    return (
      <div className="auth-page">
        <h1 className="text-2xl">Save your recovery codes</h1>
        <div className="mt-4">
          <RecoveryCodesView
            codes={codes}
            onDone={async () => {
              setCodes(null);
              await refresh();
              nav(home, { replace: true });
            }}
          />
        </div>
      </div>
    );

  return (
    <div className="auth-page">
      <h1 className="text-2xl">{setup ? "Set up your authenticator" : "Two-step verification"}</h1>
      <p className="mb-6 mt-1 text-sm text-ink-muted">
        {setup
          ? "Staff accounts must use an authenticator app to sign in."
          : useRecovery
            ? "Enter one of your saved recovery codes"
            : "Enter the code from your authenticator app"}
      </p>
      {useRecovery ? (
        <form onSubmit={redeem} className="space-y-4">
          {err && <Alert kind="error">{err}</Alert>}
          <Field label="Recovery code">
            <Input
              autoComplete="off"
              required
              value={recovery}
              onChange={(e) => setRecovery(e.target.value)}
              placeholder="XXXXX-XXXXX"
            />
          </Field>
          <Button type="submit" loading={busy} className="w-full">
            Use recovery code
          </Button>
          <button
            type="button"
            className="w-full text-sm text-ink-muted hover:underline"
            onClick={() => {
              setUseRecovery(false);
              setErr(null);
            }}
          >
            Use authenticator code instead
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-4">
          {err && <Alert kind="error">{err}</Alert>}
          {!factorId && !err && <Spinner />}
          {setup && (
            <div className="text-sm">
              <p className="font-medium">
                Delete any old entry for this site in your authenticator app first, then scan this
                new code.
              </p>
              <img
                src={qrSrc(setup.qr)}
                alt="Authenticator QR code"
                className="mx-auto my-3 h-44 w-44 rounded bg-white p-2"
              />
              <p className="break-all text-xs text-ink-muted">
                Can't scan? Enter this key: <span className="font-mono">{setup.secret}</span>
              </p>
            </div>
          )}
          {factorId && <CodeBoxes value={code} onChange={setCode} autoFocus />}
          <Button type="submit" loading={busy} disabled={!factorId} className="w-full">
            Verify
          </Button>
          {!setup && factorId && (
            <button
              type="button"
              className="w-full text-sm text-ink-muted hover:underline"
              onClick={() => {
                setUseRecovery(true);
                setErr(null);
              }}
            >
              Use a recovery code
            </button>
          )}
          <button
            type="button"
            className="w-full text-sm text-ink-muted hover:underline"
            onClick={() => setLost((v) => !v)}
          >
            Lost your authenticator? Contact an admin
          </button>
          {lost && (
            <Alert kind="info">
              Use a recovery code, or contact an admin at your organization. They can reset your
              two-step sign-in so you can set it up again.
            </Alert>
          )}
        </form>
      )}
      <button
        type="button"
        className="mt-4 w-full text-sm text-ink-muted hover:underline"
        onClick={async () => {
          await signOut();
          nav("/login");
        }}
      >
        Sign out
      </button>
    </div>
  );
}
