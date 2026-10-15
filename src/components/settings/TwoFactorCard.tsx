import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { ensureStepUp } from '@/lib/security-client';
import { Button, Field, Input, Modal } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { canTurnOffTwoStep, qrSrc } from '@/lib/mfa-policy';
import { clearPendingSetup, mfaRequest } from '@/lib/mfa-client';

type Setup = { id: string; qr: string; secret: string };

/** Shows recovery codes once with Copy/Download and an "I saved my codes" gate. */
export function RecoveryCodesView({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const text = `UControl Billing recovery codes\nEach code works once.\n\n${codes.join('\n')}\n`;
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = 'recovery-codes.txt'; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm">Save these recovery codes. If you lose your phone, each code lets you sign in once. They won't be shown again.</p>
      <ul className="grid grid-cols-2 gap-2 rounded border border-line p-3 font-mono text-sm">{codes.map(c => <li key={c}>{c}</li>)}</ul>
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success('Codes copied.'), () => toast.error('Could not copy.'))}>Copy</Button>
        <Button type="button" variant="secondary" onClick={download}>Download (.txt)</Button>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} /> I saved my codes</label>
      <div className="flex justify-end"><Button onClick={onDone} disabled={!saved}>Continue</Button></div>
    </div>
  );
}

/** Two-factor authentication (TOTP) settings card. */
export function TwoFactorCard() {
  const { ctx } = useAuth();
  const canTurnOff = canTurnOffTwoStep(ctx?.role);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [offCode, setOffCode] = useState('');
  const [regen, setRegen] = useState(false);
  const [regenCode, setRegenCode] = useState('');

  const load = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) toast.error('We could not load your two-factor status. Please refresh.');
    const id = data?.totp?.find(f => f.status === 'verified')?.id ?? null;
    setActiveId(id);
    if (id) mfaRequest<{ remaining: number }>('recovery_count').then(r => setRemaining(r.remaining), () => setRemaining(null));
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
      setCode(''); setCodes(null); setOpen(true);
    } finally { setBusy(false); }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!setup) return;
    if (!/^\d{6}$/.test(code)) { toast.error('Enter the 6-digit code from your authenticator app.'); return; }
    setBusy(true);
    const ch = await supabase.auth.mfa.challenge({ factorId: setup.id });
    const v = ch.error ? ch : await supabase.auth.mfa.verify({ factorId: setup.id, challengeId: ch.data.id, code });
    if (v.error) { setBusy(false); toast.error("That code didn't work. Check your app and try again."); return; }
    void clearPendingSetup();
    try { setCodes((await mfaRequest<{ codes: string[] }>('recovery_generate', { fresh: true })).codes); }
    catch { toast.error('Two-step is on, but recovery codes could not be created. Use "Regenerate recovery codes".'); setOpen(false); }
    setBusy(false);
    toast.success('Two-factor authentication is enabled.');
    void load();
  };

  const cancel = async () => {
    if (setup && !activeId) await supabase.auth.mfa.unenroll({ factorId: setup.id });
    setOpen(false); setSetup(null); setCode(''); setCodes(null);
  };

  const disable = async () => {
    if (!activeId || !canTurnOff) return;
    if (!/^\d{6}$/.test(offCode)) { toast.error('Enter the current 6-digit code from your authenticator app.'); return; }
    setBusy(true);
    try {
      await mfaRequest('turn_off', { code: offCode });
      await supabase.auth.refreshSession();
      toast.success('Two-factor authentication is disabled.');
      setConfirmOff(false); setOffCode(''); void load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'We could not disable two-factor authentication.'); }
    finally { setBusy(false); }
  };

  const regenerate = async () => {
    if (!/^\d{6}$/.test(regenCode)) { toast.error('Enter the current 6-digit code from your authenticator app.'); return; }
    setBusy(true);
    try { setCodes((await mfaRequest<{ codes: string[] }>('recovery_generate', { code: regenCode })).codes); setRegenCode(''); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not create new codes.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="tfa-card" aria-labelledby="tfa-title">
      <div>
        <h3 id="tfa-title" className="tfa-title">Two-factor authentication</h3>
        <p className="tfa-sub">Require a code from an authenticator app when signing in.</p>
      </div>
      <div className="tfa-foot">
        <div>
          <p className="tfa-status">{loading ? 'Checking…' : activeId ? 'Enabled' : 'Not enabled'}</p>
          {activeId && remaining !== null && <p className="tfa-sub">Recovery codes left: {remaining} of 10</p>}
        </div>
        {!loading && (activeId
          ? <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" className="tfa-btn tfa-btn--outline" onClick={() => { setCodes(null); setRegen(true); }} disabled={busy}>Regenerate recovery codes</button>
              {canTurnOff
                ? <button type="button" className="tfa-btn tfa-btn--outline" onClick={() => setConfirmOff(true)} disabled={busy}>Disable two-factor authentication</button>
                : <p className="tfa-sub">Two-step sign-in is required for staff accounts and can't be turned off.</p>}
            </div>
          : <button type="button" className="tfa-btn" onClick={begin} disabled={busy}>{busy ? 'Starting…' : 'Set up two-factor authentication'}</button>)}
      </div>

      <Modal open={open} onClose={codes ? () => {} : cancel} title={codes ? 'Save your recovery codes' : 'Set up two-factor authentication'}>
        {setup && !codes && (
          <form onSubmit={verify} className="space-y-3">
            <p className="text-sm">1. Delete any old entry for this site in your authenticator app first, then scan this new code.</p>
            <img src={qrSrc(setup.qr)} alt="Authenticator QR code" className="h-44 w-44 rounded bg-white p-2" />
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
        {codes && <RecoveryCodesView codes={codes} onDone={() => { setOpen(false); setSetup(null); setCodes(null); void load(); }} />}
      </Modal>

      <Modal open={regen} onClose={() => { if (!codes) setRegen(false); }} title="Regenerate recovery codes">
        {!codes ? (
          <div className="space-y-3">
            <p className="text-sm">Your old recovery codes will stop working.</p>
            <Field label="Current 6-digit code"><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={regenCode} onChange={e => setRegenCode(e.target.value.replace(/\D/g, ''))} /></Field>
            <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setRegen(false)}>Cancel</Button><Button onClick={regenerate} loading={busy}>Create new codes</Button></div>
          </div>
        ) : <RecoveryCodesView codes={codes} onDone={() => { setRegen(false); setCodes(null); void load(); }} />}
      </Modal>

      <Modal open={confirmOff} onClose={() => setConfirmOff(false)} title="Disable two-factor authentication?"
        footer={<><Button variant="ghost" onClick={() => setConfirmOff(false)}>Keep it on</Button><Button variant="danger" onClick={disable} loading={busy}>Disable</Button></>}>
        <p className="text-sm">After this, signing in will only need your password.</p>
        <p className="mt-2 text-sm">Your current authenticator code will stop working. If you turn it on again, delete the old entry in your app and scan the new QR code.</p>
        <div className="mt-3"><Field label="Current 6-digit code"><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={offCode} onChange={e => setOffCode(e.target.value.replace(/\D/g, ''))} /></Field></div>
      </Modal>
    </section>
  );
}
