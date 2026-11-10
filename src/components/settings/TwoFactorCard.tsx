import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { ensureStepUp } from "@/lib/security-client";
import { useAuth } from "@/lib/auth";
import { canTurnOffTwoStep, qrSrc } from "@/lib/mfa-policy";
import { clearPendingSetup, mfaRequest, notifySecurityChange } from "@/lib/mfa-client";

import { Button } from "@/components/ui/Button";

type Setup = { id: string; qr: string; secret: string };

/** Six separate digit boxes that behave like one code field. */
export function CodeBoxes({
  value,
  onChange,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, d: string) => {
    const arr = value.padEnd(6, " ").split("");
    arr[i] = d || " ";
    onChange(arr.join("").replace(/\s+$/, "").replace(/ /g, ""));
  };
  return (
    <div className="tfa-otp" role="group" aria-label="6-digit code">
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="tfa-otp-box"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1}`}
          maxLength={1}
          value={value[i] ?? ""}
          autoFocus={autoFocus && i === 0}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, "").slice(-1);
            set(i, d);
            if (d) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !value[i]) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            const p = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (p) {
              e.preventDefault();
              onChange(p);
              refs.current[Math.min(p.length, 5)]?.focus();
            }
          }}
        />
      ))}
    </div>
  );
}

/** Shows recovery codes once with Copy/Download and an "I saved my codes" gate. */
export function RecoveryCodesView({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const text = `REVLENS recovery codes\nEach code works once.\n\n${codes.join("\n")}\n`;
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = "recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm">
        Save these recovery codes. If you lose your phone, each code lets you sign in once. They
        won't be shown again.
      </p>
      <ul className="tfa-codes">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          className="tfa-btn tfa-btn--outline"
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => toast.success("Codes copied."),
              () => toast.error("Could not copy."),
            )
          }
        >
          Copy
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="tfa-btn tfa-btn--outline"
          onClick={download}
        >
          Download
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I
        saved my codes
      </label>
      <div className="flex justify-end">
        <Button
          type="button"
          className="tfa-btn"
          onClick={onDone}
          disabled={!saved}
          hint="Confirm you saved your recovery codes"
        >
          Done
        </Button>
      </div>
    </div>
  );
}

type Mode = "idle" | "setup" | "codes" | "off" | "regen";

/** Two-factor authentication (TOTP) settings card — setup, disable and recovery codes all inline. */
export function TwoFactorCard() {
  const { ctx } = useAuth();
  const canOff = canTurnOffTwoStep(ctx?.role, ctx?.mfa_required !== false);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("idle");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);

  const load = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) toast.error("We could not load your two-factor status. Please refresh.");
    const id = data?.totp?.find((f) => f.status === "verified")?.id ?? null;
    setActiveId(id);
    if (id)
      mfaRequest<{ remaining: number }>("recovery_count").then(
        (r) => setRemaining(r.remaining),
        () => setRemaining(null),
      );
    setLoading(false);
  };
  useEffect(() => {
    void load();
  }, []);

  const reset = () => {
    setMode("idle");
    setSetup(null);
    setCode("");
    setCodes(null);
    setShowKey(false);
  };

  const begin = async () => {
    setBusy(true);
    try {
      try {
        await ensureStepUp();
      } catch {
        toast.error("Please confirm your identity to continue.");
        return;
      }
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.all ?? [])
        if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      const en = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Authenticator ${Date.now()}`,
      });
      if (en.error) {
        toast.error("We could not start setup. Please try again.");
        return;
      }
      setSetup({ id: en.data.id, qr: en.data.totp.qr_code, secret: en.data.totp.secret });
      setCode("");
      setShowKey(false);
      setMode("setup");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!setup) return;
    if (!/^\d{6}$/.test(code)) {
      toast.error("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    const ch = await supabase.auth.mfa.challenge({ factorId: setup.id });
    const v = ch.error
      ? ch
      : await supabase.auth.mfa.verify({ factorId: setup.id, challengeId: ch.data.id, code });
    if (v.error) {
      setBusy(false);
      toast.error("That code didn't work. Check your app and try again.");
      return;
    }
    void clearPendingSetup();
    void notifySecurityChange("enabled");
    toast.success("Two-factor authentication is enabled.");
    try {
      setCodes((await mfaRequest<{ codes: string[] }>("recovery_generate", { fresh: true })).codes);
      setMode("codes");
    } catch {
      toast.error(
        'Two-step is on, but recovery codes could not be created. Use "Regenerate recovery codes".',
      );
      reset();
    }
    setBusy(false);
    void load();
  };

  const cancel = async () => {
    if (setup && !activeId) await supabase.auth.mfa.unenroll({ factorId: setup.id });
    void clearPendingSetup();
    reset();
  };

  const disable = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId || !canOff) return;
    if (!/^\d{6}$/.test(code)) {
      toast.error("Enter the current 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    try {
      await mfaRequest("turn_off", { code });
      await supabase.auth.refreshSession();
      toast.success("Two-factor authentication is disabled.");
      reset();
      void load();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "We could not disable two-factor authentication.",
      );
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      toast.error("Enter the current 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    try {
      setCodes((await mfaRequest<{ codes: string[] }>("recovery_generate", { code })).codes);
      setCode("");
      setMode("codes");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create new codes.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tfa-card" aria-labelledby="tfa-title">
      <div>
        <h3 id="tfa-title" className="tfa-title">
          Two-factor authentication
        </h3>
        <p className="tfa-sub">Require a code from an authenticator app when signing in.</p>
      </div>

      {mode === "setup" && setup && (
        <form onSubmit={verify} className="tfa-panel">
          <p className="text-sm">
            Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator,
            Authy), or enter the key manually, then type the 6-digit code it shows.
          </p>
          <p className="text-sm font-semibold">
            Delete any old entry for this site in your authenticator app first.
          </p>
          <img src={qrSrc(setup.qr)} alt="Authenticator QR code" className="tfa-qr" />
          {showKey ? (
            <p className="tfa-sub break-all">
              Manual entry key: <span className="font-mono">{setup.secret}</span>
            </p>
          ) : (
            <Button
              type="button"
              variant="ghost"
              className="tfa-link"
              onClick={() => setShowKey(true)}
            >
              Can't scan? Show key
            </Button>
          )}
          <CodeBoxes value={code} onChange={setCode} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="tfa-btn tfa-btn--outline"
              onClick={cancel}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" className="tfa-btn" disabled={busy}>
              {busy ? "Checking…" : "Confirm"}
            </Button>
          </div>
        </form>
      )}

      {mode === "codes" && codes && (
        <div className="tfa-panel">
          <RecoveryCodesView
            codes={codes}
            onDone={() => {
              reset();
              void load();
            }}
          />
        </div>
      )}

      {(mode === "off" || mode === "regen") && (
        <form onSubmit={mode === "off" ? disable : regenerate} className="tfa-panel">
          <p className="text-sm">
            {mode === "off"
              ? "Your current authenticator code will stop working. If you turn it on again, scan the new QR code."
              : "Your old recovery codes will stop working."}
          </p>
          <p className="tfa-sub">Enter the current 6-digit code from your app.</p>
          <CodeBoxes value={code} onChange={setCode} autoFocus />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="tfa-btn tfa-btn--outline"
              onClick={reset}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="secondary"
              className="tfa-btn tfa-btn--outline"
              disabled={busy}
            >
              {busy ? "Working…" : mode === "off" ? "Disable" : "Create new codes"}
            </Button>
          </div>
        </form>
      )}

      {mode === "idle" && (
        <div className="tfa-foot">
          <div>
            <p className="tfa-status" role="status">
              {!loading && activeId ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="tfa-btn tfa-btn--outline"
                  title="Regenerate recovery codes"
                  onClick={() => {
                    setCode("");
                    setMode("regen");
                  }}
                  disabled={busy}
                >
                  Enabled
                </Button>
              ) : loading ? (
                "Checking…"
              ) : (
                "Not enabled"
              )}
            </p>
            {activeId && remaining !== null && (
              <p className="tfa-sub">Recovery codes left: {remaining} of 10</p>
            )}
          </div>
          {!loading &&
            (activeId ? (
              <div className="flex flex-wrap items-center justify-end gap-2">
                {!canOff && <span className="tfa-sub">Required for staff accounts</span>}
                <Button
                  type="button"
                  variant="secondary"
                  className="tfa-btn tfa-btn--outline"
                  onClick={() => {
                    setCode("");
                    setMode("regen");
                  }}
                  disabled={busy}
                >
                  Regenerate recovery codes
                </Button>
                {canOff && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="tfa-btn tfa-btn--outline"
                    onClick={() => {
                      setCode("");
                      setMode("off");
                    }}
                    disabled={busy}
                  >
                    Disable two-factor authentication
                  </Button>
                )}
              </div>
            ) : (
              <Button type="button" className="tfa-btn" onClick={begin} disabled={busy}>
                {busy ? "Starting…" : "Set up two-factor authentication"}
              </Button>
            ))}
        </div>
      )}
    </section>
  );
}
