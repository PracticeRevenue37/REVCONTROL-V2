import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { ensureStepUp } from '@/lib/security-client';
import { Button, Field, Input, Modal } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { canTurnOffTwoStep, clearPendingSetup, qrSrc } from '@/lib/mfa-policy';

type Setup = { id: string; qr: string; secret: string };

/** Two-factor authentication (TOTP) settings card. */
export function TwoFactorCard() {
  const { ctx } = useAuth();
  const canTurnOff = canTurnOffTwoStep(ctx?.role);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);

  const load = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) toast.error('We could not load your two-factor status. Please refresh.');
    setActiveId(data?.totp?.find(f => f.status === 'verified')?.id ?? null);
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  const begin = async () => {
    setBusy(true);
    try {
      try { await ensureStepUp(); } catch { toast.error('Please confirm your identity to continue.'); return; }
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      const en = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${Date.now()}` });
      if (en.error) { toast.error('We could not start setup. Please try again.'); return; }
      setSetup({ id: en.data.id, qr: en.data.totp.qr_code, secret: en.data.totp.secret });
      setCode(''); setDone(false); setOpen(true);
    } finally { setBusy(false); }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!setup) return;
    if (!/^\d{6}$/.test(code)) { toast.error('Enter the 6-digit code from your authenticator app.'); return; }
    setBusy(true);
    const ch = await supabase.auth.mfa.challenge({ factorId: setup.id });
    const v = ch.error ? ch : await supabase.auth.mfa.verify({ factorId: setup.id, challengeId: ch.data.id, code });
    setBusy(false);
    if (v.error) { toast.error("That code didn't work. Check your app and try again."); return; }
    setDone(true);
    clearPendingSetup();
    toast.success('Two-factor authentication is enabled.');
    void load();
  };

  const cancel = async () => {
    if (setup && !done) await supabase.auth.mfa.unenroll({ factorId: setup.id });
    setOpen(false); setSetup(null); setCode(''); setDone(false);
  };

  const disable = async () => {
    if (!activeId || !canTurnOff) return;
    setBusy(true);
    try {
      try { await ensureStepUp(); } catch { toast.error('Please confirm your identity to continue.'); return; }
      const r = await supabase.auth.mfa.unenroll({ factorId: activeId });
      if (r.error) { toast.error('We could not disable two-factor authentication. Please try again.'); return; }
      toast.success('Two-factor authentication is disabled.');
      setConfirmOff(false); void load();
    } finally { setBusy(false); }
  };

  return (
    <section className="tfa-card" aria-labelledby="tfa-title">
      <div>
        <h3 id="tfa-title" className="tfa-title">Two-factor authentication</h3>
        <p className="tfa-sub">Require a code from an authenticator app when signing in.</p>
      </div>
      <div className="tfa-foot">
        <p className="tfa-status">{loading ? 'Checking…' : activeId ? 'Enabled' : 'Not enabled'}</p>
        {!loading && (activeId
          ? (canTurnOff
            ? <button type="button" className="tfa-btn tfa-btn--outline" onClick={() => setConfirmOff(true)} disabled={busy}>Disable two-factor authentication</button>
            : <p className="tfa-sub">Two-step sign-in is required for staff accounts and can't be turned off.</p>)
          : <button type="button" className="tfa-btn" onClick={begin} disabled={busy}>{busy ? 'Starting…' : 'Set up two-factor authentication'}</button>)}
      </div>

      <Modal open={open} onClose={cancel} title={done ? 'Two-factor authentication enabled' : 'Set up two-factor authentication'}>
        {setup && !done && (
          <form onSubmit={verify} className="space-y-3">
            <p className="text-sm">1. Delete any old entry for this site in your authenticator app first, then scan this new code.</p>
            <img
              src={qrSrc(setup.qr)}
              alt="Authenticator QR code"
              className="h-44 w-44 rounded bg-white p-2"
            />
            <p className="break-all text-xs text-muted-foreground">Can't scan? Enter this key: <span className="font-mono">{setup.secret}</span></p>
            <Field label="2. Enter the 6-digit code">
              <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
              <Button type="submit" loading={busy}>Verify and enable</Button>
            </div>
          </form>
        )}
        {setup && done && (
          <div className="space-y-3">
            <p className="text-sm">You'll be asked for a code from your app each time you sign in.</p>
            <p className="text-sm">Save this setup key somewhere safe. You can use it to add your account to a new device. It won't be shown again:</p>
            <p className="break-all rounded border border-line p-3 font-mono text-sm">{setup.secret}</p>
            <div className="flex justify-end"><Button onClick={cancel}>Done</Button></div>
          </div>
        )}
      </Modal>

      <Modal open={confirmOff} onClose={() => setConfirmOff(false)} title="Disable two-factor authentication?"
        footer={<><Button variant="ghost" onClick={() => setConfirmOff(false)}>Keep it on</Button><Button variant="danger" onClick={disable} loading={busy}>Disable</Button></>}>
        <p className="text-sm">After this, signing in will only need your password.</p>
        <p className="mt-2 text-sm">Your current authenticator code will stop working. If you turn it on again, delete the old entry in your app and scan the new QR code.</p>
      </Modal>
    </section>
  );
}
