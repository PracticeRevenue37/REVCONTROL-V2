import { EmailPreview } from '@/components/admin/EmailPreview';
import { ensureStepUp } from '@/lib/security-client';
import { useState } from 'react';
import { Building2, Mail, ShieldCheck, Database, ToggleLeft, Plug } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { rpc } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { Alert, Badge, Button, Card, Field, Input, Loadable, Modal, PageHeader } from '@/components/ui';
import EngineSettings from './EngineSettings';
import { TwoFactorCard } from '@/components/settings/TwoFactorCard';
import { StagingDataCard } from '@/components/admin/StagingDataCard';
import { KeyRound } from 'lucide-react';
import { useAuth } from '@/lib/auth';

function StaffMfaSetting() {
  const { refresh } = useAuth();
  const state = useAsync(async () => {
    const { data, error } = await supabase.from('engine_settings').select('value').eq('key','security.require_mfa_internal').maybeSingle();
    if (error) throw new Error('Setting unavailable.');
    return String(data?.value ?? 'true') !== 'false';
  },[]);
  const [confirm,setConfirm] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string | null>(null);
  const on = state.data !== false;
  const save = async () => {
    setBusy(true); setError(null);
    // Close the warning first so the identity check is the only open dialog and can receive typing.
    setConfirm(false);
    try { await ensureStepUp(); const { error: saveError } = await supabase.rpc('admin_set_setting',{p_key:'security.require_mfa_internal',p_value:!on}); if (saveError) throw new Error(`Could not save: ${saveError.message}`); state.reload(true); await refresh(); toast.success(on ? 'Two-step sign-in is no longer required for staff.' : 'Two-step sign-in is required for staff again.'); }
    catch (e) { toast.error(e instanceof Error && e.message !== 'Verification cancelled.' ? e.message : 'Identity check was cancelled. Please try again.'); }
    finally { setBusy(false); }
  };
  return <Card title="Require two-step sign-in for staff accounts"><Loadable state={state}>{() => <div className="settings-row"><span className="text-sm">{on ? 'On' : 'Off'} — admin, coder and sales {on ? 'must enter an authenticator code' : 'can sign in with just their password'}.</span><Button variant={on ? 'secondary' : 'primary'} onClick={() => { setError(null); setConfirm(true); }}>{on ? 'Turn off' : 'Turn on'}</Button></div>}</Loadable>
    <Modal open={confirm} onClose={() => setConfirm(false)} title={on ? 'Stop requiring two-step sign-in?' : 'Require two-step sign-in?'} footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button><Button loading={busy} onClick={save}>Verify & save</Button></>}>
      <Alert kind="warning">{on ? 'Staff will be able to sign in and open admin data with only a password, and can remove their authenticator. This weakens account security.' : 'Staff will need their authenticator code again to sign in and open admin data.'}</Alert>
      <p className="mt-3 text-sm">This change is recorded in the audit log.</p>{error && <Alert kind="error">{error}</Alert>}</Modal>
  </Card>;
}
function AcceptUploadsSetting() {
  const state = useAsync(async () => {
    const { data, error } = await supabase.from('engine_settings').select('value').eq('key','uploads.accept_real').maybeSingle();
    if (error) throw new Error('Setting unavailable.');
    return data?.value === true;
  },[]);
  const [confirm,setConfirm] = useState(false);
  const [busy,setBusy] = useState(false);
  const on = state.data === true;
  const save = async () => {
    setBusy(true); setConfirm(false);
    try { await ensureStepUp(); const { error } = await supabase.rpc('admin_set_setting',{p_key:'uploads.accept_real',p_value:!on}); if (error) throw new Error(`Could not save: ${error.message}`); state.reload(true); toast.success(on ? 'Real uploads are now closed.' : 'Real uploads are now open.'); }
    catch (e) { toast.error(e instanceof Error && e.message !== 'Verification cancelled.' ? e.message : 'Identity check was cancelled. Please try again.'); }
    finally { setBusy(false); }
  };
  return <Card title="Accept real uploads"><Loadable state={state}>{() => <div className="settings-row"><span className="text-sm">{on ? 'On' : 'Off'} — practices {on ? 'can upload billing files' : 'see “Uploads open soon” and cannot upload files'}.</span><Button variant={on ? 'secondary' : 'primary'} onClick={() => setConfirm(true)}>{on ? 'Turn off' : 'Turn on'}</Button></div>}</Loadable>
    <Modal open={confirm} onClose={() => setConfirm(false)} title={on ? 'Stop accepting real uploads?' : 'Start accepting real uploads?'} footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button><Button loading={busy} onClick={save}>Verify & save</Button></>}>
      <Alert kind="warning">{on ? 'Practices will no longer be able to upload files.' : 'Practices with a signed BAA will be able to upload real billing data.'}</Alert>
      <p className="mt-3 text-sm">This change is recorded in the audit log.</p></Modal>
  </Card>;
}
const sections = [['account','Two-step verification',KeyRound],['branding','Branding',Building2],['email','Email provider',Mail],['preview','Email preview',Mail],['security','Security policies',ShieldCheck],['retention','Data retention',Database],['features','Feature flags',ToggleLeft],['integrations','Integrations',Plug],['engine','Audit engine',Database]] as const;

export default function AdvancedAdminSettings() {
  const [tab, setTab] = useState('account');
  return <div><PageHeader title="Admin settings" /><div className="settings-layout"><nav aria-label="Admin settings sections" className="settings-nav">
    {sections.map(([id,label,Icon]) => <Button key={id} variant="ghost" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon className="h-4 w-4 shrink-0" />{label}</Button>)}
  </nav><div className="settings-content">
    {tab === 'account' && <TwoFactorCard />}
    {tab === 'branding' && <Card title="Email branding"><UnavailableRows rows={['From name','From email']} /><p className="settings-unavailable">Sender settings are managed securely outside this page. Editing them here is not connected.</p></Card>}
    {tab === 'email' && <Card title="Transactional email"><UnavailableRows rows={['Resend','Postmark']} /><p className="settings-unavailable">The configured provider cannot be verified from this page. Provider switching is not connected here.</p></Card>}
    {tab === 'preview' && <EmailPreview />}
    {tab === 'security' && <AcceptUploadsSetting />}
    {tab === 'security' && <StaffMfaSetting />}
    {tab === 'security' && <Card title="Security policies"><dl>{[['Password length','At least 12 characters'],['Absolute session maximum','12 hours'],['Idle timeout','15 minutes internal · 60 minutes practice'],['Failed sign-ins','Challenge after 5 in 15 minutes · Lock after 10 for 30 minutes'],['Sensitive action verification','Within 5 minutes']].map(([label,value]) => <div className="settings-row" key={label}><dt>{label}</dt><dd className="text-sm">{value}</dd></div>)}</dl><Alert>These are application policy requirements, not verified hosted settings. Policy editing and rate-limit configuration are not connected.</Alert></Card>}
    {tab === 'retention' && <AdminRetention />}
    {tab === 'features' && <Card title="Feature flags"><UnavailableRows rows={['Audit Guide chat','Tier 2','AI summary']} /><p className="settings-unavailable">Feature controls are not connected. No audit or chat behavior has been changed.</p></Card>}
    {tab === 'integrations' && <Card title="Integration status"><UnavailableRows rows={['Resend','Turnstile','SAM.gov','Zoho']} /><p className="settings-unavailable">Connection verification is unavailable. No credentials or key values are displayed.</p></Card>}
    {tab === 'engine' && <EngineSettings />}
    {tab === 'features' && <StagingDataCard />}
  </div></div></div>;
}
function UnavailableRows({ rows }: { rows:string[] }) {
  return <div>{rows.map(label => <div key={label} className="settings-row"><strong>{label}</strong><Badge>Not verified</Badge></div>)}</div>;
}
function AdminRetention() {
  const state = useAsync(async () => {
    const { data, error } = await supabase.from('engine_settings').select('value').eq('key','retention.days_after_release').maybeSingle();
    if (error || typeof data?.value !== 'number') throw new Error('Configured retention period unavailable.');
    return data.value;
  },[]);
  const [days,setDays] = useState<string | null>(null);
  const [confirm,setConfirm] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string | null>(null);
  const save = async () => {
    const value = Number(days ?? state.data);
    if (!Number.isInteger(value) || value < 1 || value > 3650) { setError('Enter 1–3650 whole days.'); return; }
    setBusy(true);
    try { await rpc('admin_set_setting',{p_key:'retention.days_after_release',p_value:value}); setConfirm(false); state.reload(true); toast.success('Retention period saved.'); }
    catch { setError('Please verify your identity and try again.'); }
    finally { setBusy(false); }
  };
  return <Card title="Data retention"><Loadable state={state}>{value => <div className="space-y-4"><Field label="Days after report release"><Input type="number" min={1} max={3650} value={days ?? String(value)} onChange={e => setDays(e.target.value)} /></Field><p className="text-sm text-ink-muted">Raw uploads and chart notes are purged after release; de-identified totals are retained.</p><Button onClick={() => {setError(null);setConfirm(true);}}>Review change</Button></div>}</Loadable>
    <Modal open={confirm} onClose={() => setConfirm(false)} title="Confirm retention change" footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button><Button loading={busy} onClick={save}>Verify & save</Button></>}><p>Change retention to {days ?? state.data} days after report release? This affects automatic deletion and is recorded in the audit log.</p>{error && <Alert kind="error">{error}</Alert>}</Modal>
  </Card>;
}