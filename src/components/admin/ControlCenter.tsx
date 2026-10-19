import { useState, type ReactNode } from 'react';
import { Activity, ArrowLeft, ArrowRight, Bot, Check, ChevronRight, Clock3, Database, FileCheck2, LifeBuoy, LockKeyhole, Mail, Pause, RefreshCw, ShieldAlert, ShieldCheck, UploadCloud, Users, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast, Toaster } from 'sonner';
import { supabase } from '@/lib/supabase';
import { Link } from '@/lib/router-compat';
import { Button } from '@/components/ui';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { countBuckets, percentage, type ControlData, type EventRow, type WindowKey } from '@/lib/admin/control-center';
import { OverviewStats, AuditBreakdown, OverviewActivity } from './OverviewInsights';
import { useAuth } from '@/lib/auth';

async function request(body: { action: string; code?: string }): Promise<any> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Sign in required');
  const res = await fetch('/api/public/admin-control', { method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error ?? 'Admin service unavailable');
  return result;
}
const number = (v: number | null | undefined) => v == null ? 'Unavailable' : v.toLocaleString();
const pct = (v: number | null | undefined) => v == null ? 'No data' : `${v}%`;
const roleNames: Record<string, string> = { practice_owner: 'Practice owner', practice_member: 'Practice member', coder: 'Coder', sales: 'Sales', admin: 'Admin' };
function Empty({ children = 'No recorded activity for this period.' }: { children?: ReactNode }) { return <div className="control-empty"><Activity size={23} aria-hidden="true" /><p>{children}</p></div>; }
function Panel({ title, aside, children, className = '' }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) { return <section className={`control-panel ${className}`}><div className="control-panel-head"><h2>{title}</h2>{aside}</div>{children}</section>; }
function Range({ value, onChange }: { value: WindowKey; onChange: (v: WindowKey) => void }) { return <div className="control-range" aria-label="Time period">{(['1D','1W','1M'] as const).map(v => <Button key={v} variant="ghost" aria-pressed={value === v} onClick={() => onChange(v)} className={value === v ? 'selected' : ''}>{v}</Button>)}</div>; }
function Spark({ events, danger = false }: { events: EventRow[] | null; danger?: boolean }) {
  if (!events?.length) return <div className="control-spark-empty" aria-label="No trend data" />;
  const values = countBuckets(events, Date.now() - 7 * 864e5, 7, 864e5), max = Math.max(...values, 1);
  return <svg viewBox="0 0 100 30" className={`control-spark ${danger ? 'danger' : ''}`} role="img" aria-label="Recorded events over the last seven days">{values.map((v,i) => <rect key={i} x={i*14+1} y={30-v/max*28} width="8" height={v/max*28} rx="2" />)}</svg>;
}
function KPI({ title, value, caption, icon: Icon, events }: { title: string; value: string; caption: string; icon: typeof Activity; events: EventRow[] | null }) { return <section className="control-panel control-kpi"><div className="control-kpi-title"><h2>{title}</h2><span className="control-icon"><Icon size={19} /></span></div><strong className="control-value">{value}</strong><div className="control-kpi-bottom"><p>{caption}</p><Spark events={events} /></div></section>; }
function Uploads({ data }: { data: ControlData }) {
  const [range, setRange] = useState<WindowKey>('1M');
  const since = Date.now() - ({ '1D': 1, '1W': 7, '1M': 30 }[range]) * 864e5;
  const rows = data.uploads?.filter(r => Date.parse(r.at) >= since);
  const categories = [{ label: '837P', match: /837|claims/i }, { label: '835', match: /835|remit/i }, { label: 'CSV', match: /csv|charge|aging|ar_|payment|cpt|denial|fee|staff|provider/i }, { label: 'Chart notes', match: /chart|note/i }];
  const counts = categories.map(c => ({ label: c.label, count: rows?.filter(r => c.match.test(r.type)).length ?? 0 }));
  const max = Math.max(...counts.map(c => c.count), 1), total = counts.reduce((a,c) => a+c.count,0);
  return <Panel title="Uploads by type" aside={<Range value={range} onChange={setRange} />} className="control-uploads">
    <p className="control-caption">{rows ? `${total.toLocaleString()} classified uploads · Last ${range === '1D' ? '24 hours' : range === '1W' ? '7 days' : '30 days'}` : 'Upload records unavailable'}</p>
    {total ? <div className="control-upload-bars">{counts.map(c => <div key={c.label}><strong>{c.count}</strong><div className="control-upload-track"><div className={c.count === max ? 'highest' : ''} style={{ height: `${c.count/max*100}%` }} /></div><span>{c.label}</span></div>)}</div> : <Empty>{rows ? 'No classified uploads in this period.' : 'Upload records unavailable.'}</Empty>}
    <div className="control-service-grid">{data.services.map(s => <div key={s.label} className="control-service"><span>{s.label}</span><strong>{pct(s.rate)}{s.rate != null && (s.rate === 100 ? <Check className="control-good" size={15} aria-label="Successful" /> : <X className="control-bad" size={15} aria-label="Failures recorded" />)}</strong></div>)}</div>
    <p className="control-caption control-source-note">Recorded outcomes · Last 30 days</p>
  </Panel>;
}
const actions = [
  { id: 'retry', label: 'Retry stuck audits', icon: RefreshCw, available: true, detail: 'Resume audits that stopped making progress (queued over 2 minutes or running over 20 minutes) using the existing recovery step. Audit calculations are unchanged.' },
  { id: 'reference', label: 'Reload reference data', icon: Database, available: true, detail: 'Download and reload the official OIG exclusion list now (the same job that runs monthly). CMS files still need an official upload on Reference data.' },
  { id: 'hourly', label: 'Run hourly job now', icon: Clock3, available: true, detail: 'Run the existing hourly job, including upload reminders, alerts and configured retention/deletion processing.' },
  { id: 'emails', label: 'Resend failed emails', icon: Mail, available: true, detail: 'Process pending and failed emails within the existing three-attempt limit. Successful emails will not be resent.' },
  { id: 'integrity', label: 'Verify audit log integrity', icon: ShieldCheck, available: true, detail: 'Verify every stored hash and previous-row link. Confirmation and the result are recorded in the audit log.' },
  { id: 'pause', label: 'Pause Audit Guide chat', icon: Pause, available: true, detail: 'Pause or resume the Audit Guide chat for every practice user. While paused, users are pointed to Support.' },
] as const;
function QuickActions({ data }: { data: ControlData }) {
  const [selected, setSelected] = useState<(typeof actions)[number] | null>(null), [code, setCode] = useState('');
  const client = useQueryClient();
  const mutation = useMutation({ mutationFn: request, onSuccess: result => { toast.success(result.message); setSelected(null); setCode(''); client.invalidateQueries({ queryKey: ['admin-control'] }); }, onError: e => toast.error(e.message) });
  return <><Panel title="Quick admin actions"><div className="control-actions">{actions.filter(a => data.actions?.[a.id]).map(a => { const label = a.id === 'pause' && data.chatPaused ? 'Resume Audit Guide chat' : a.label; return <div key={a.id}><Button variant="ghost" className="control-action-icon" aria-label={label} title={a.detail} onClick={() => { setCode(''); setSelected(a); mutation.reset(); }}><a.icon size={21} /></Button><span>{label}</span></div>; })}</div></Panel>
    <Dialog open={selected != null} onOpenChange={open => { if (!open && !mutation.isPending) setSelected(null); }}><DialogContent className="control-dialog"><DialogTitle>{selected?.label}</DialogTitle><DialogDescription>{selected?.detail}</DialogDescription>{selected?.available ? <form onSubmit={e => { e.preventDefault(); if (selected) mutation.mutate({ action: selected.id, code }); }}><label htmlFor="admin-stepup">Confirm with your authenticator code</label><input id="admin-stepup" required pattern="[0-9]{6}" maxLength={6} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g,''))} /><p className="control-caption">Your action and result will be recorded in the audit log.</p>{mutation.error && <p role="alert" className="control-bad">{mutation.error.message}</p>}<div className="control-dialog-actions"><Button variant="secondary" type="button" onClick={() => setSelected(null)} disabled={mutation.isPending}>Cancel</Button><Button type="submit" loading={mutation.isPending} disabled={code.length !== 6}>Confirm action</Button></div></form> : <div className="control-dialog-actions"><Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>{selected?.id === 'reference' && <Link to="/admin/reference">Open Reference data <ChevronRight size={14} /></Link>}</div>}</DialogContent></Dialog>
  </>;
}
function MfaPanel({ data }: { data: ControlData }) {
  const users = data.users, rate = users ? percentage(users.enabled, users.total) : null;
  return <Panel title="MFA enabled users" aside={<LockKeyhole size={17} />}>
    {users ? <><div className="control-mfa-number"><strong>{users.enabled} <span>of {users.total} users</span></strong><b>{pct(rate)}</b></div><div className="control-mfa-dots" aria-label={`${users.enabled} enabled, ${users.total-users.enabled} without MFA`}>{Array.from({length:Math.min(users.total,100)},(_,i) => <span key={i} className={i < users.enabled ? 'enabled' : ''} />)}</div>{users.total > 100 && <p className="control-caption">First 100 users represented</p>}<h3>Users without MFA by role</h3><ul className="control-role-list">{users.roles.map(r => <li key={r.role}><span>{roleNames[r.role]}</span><strong>{r.withoutMfa}</strong></li>)}</ul></> : <Empty>User and MFA records unavailable.</Empty>}
  </Panel>;
}
function LoginPanel() {
  const [date,setDate] = useState(() => new Date().toISOString().slice(0,10));
  const move = (n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+n); setDate(d.toISOString().slice(0,10)); };
  return <Panel title="Login activity" aside={<div className="control-date"><Button variant="ghost" aria-label="Previous day" onClick={() => move(-1)}><ArrowLeft size={15} /></Button><input aria-label="Login activity date" type="date" value={date} max={new Date().toISOString().slice(0,10)} onChange={e => e.target.value && setDate(e.target.value)} /><Button variant="ghost" aria-label="Next day" disabled={date >= new Date().toISOString().slice(0,10)} onClick={() => move(1)}><ArrowRight size={15} /></Button><Button variant="ghost" onClick={() => setDate(new Date().toISOString().slice(0,10))}>Today</Button></div>}>
    <div className="control-hour-tiles">{Array.from({length:10},(_,i) => <div key={i}><span>{i+9 > 12 ? i-3 : i+9} {i+9 < 12 ? 'AM' : 'PM'}</span><strong>—</strong><div /></div>)}</div><div className="control-legend">{['Low','Medium','High','Peak'].map((v,i) => <span key={v}><i className={`level-${i}`} />{v}</span>)}<span>UTC</span></div><h3>Login count analysis</h3><Empty>Login event history is not connected. Last sign-in timestamps cannot reconstruct 15-minute login counts.</Empty>
  </Panel>;
}
function AuditsPanel({ data }: { data: ControlData }) {
  const [range, setRange] = useState<WindowKey>('1M');
  const n = range === '1D' ? 1 : range === '1W' ? 7 : 30;
  const start = new Date(); start.setUTCHours(0,0,0,0); start.setUTCDate(start.getUTCDate()-n+1);
  const counts = data.audits ? countBuckets(data.audits,start.getTime(),n,864e5) : [];
  const completed = countBuckets((data.audits ?? []).filter(event => event.ok), start.getTime(), n, 864e5);
  const failed = countBuckets((data.audits ?? []).filter(event => !event.ok), start.getTime(), n, 864e5);
  const points = counts.map((count,i) => ({ date: new Date(start.getTime()+i*864e5).toISOString().slice(5,10), count, completed: completed[i], failed: failed[i] }));
  return <Panel title="Audits run per day" aside={<Range value={range} onChange={setRange} />}>
    <p className="control-caption">Completed and failed runs · UTC</p>{counts.some(Boolean) ? <div className="control-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={points} margin={{left:-20,right:8,top:16,bottom:0}}><defs><pattern id="admin-audit-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="6" height="6" fill="var(--workspace-accent)" /><line x1="0" x2="0" y1="0" y2="6" stroke="var(--workspace-on-accent)" strokeOpacity=".45" strokeWidth="2" /></pattern></defs><CartesianGrid vertical={false} stroke="var(--control-line)" strokeDasharray="4 4" /><XAxis dataKey="date" tick={{ fill:'var(--control-muted)',fontSize:11 }} axisLine={false} tickLine={false} minTickGap={25} /><YAxis allowDecimals={false} tick={{ fill:'var(--control-muted)',fontSize:11 }} axisLine={false} tickLine={false} /><Tooltip cursor={{ fill: 'var(--workspace-panel)' }} content={({active,payload,label}) => active && payload?.length ? <div className="control-chart-tip"><strong>{label}</strong>{payload.map(item => <div key={String(item.dataKey)}>{item.name}: {item.value}</div>)}</div> : null} /><Bar name="Completed" dataKey="completed" stackId="runs" fill="url(#admin-audit-hatch)" maxBarSize={30} isAnimationActive={false} /><Bar name="Failed" dataKey="failed" stackId="runs" fill="var(--workspace-ink)" radius={[5,5,0,0]} maxBarSize={30} isAnimationActive={false} /></BarChart></ResponsiveContainer><div className="admin-chart-legend"><span>Completed</span><span>Failed</span></div></div> : <Empty>{data.audits ? 'No finished runs in this period.' : 'Audit run records unavailable.'}</Empty>}
    <div className="control-security"><h3>Security &amp; compliance</h3>{[{label:'Failed logins',caption:'Last 24 hours'},{label:'Suspicious alerts',caption:'Active alerts'},{label:'Locked accounts',caption:'Current accounts'}].map(r => <Link key={r.label} to="/admin/security" className="control-security-row"><strong>—</strong><span><b>{r.label}</b><small>{r.caption} · Not connected</small></span><Spark events={null} danger /><ChevronRight size={15} /></Link>)}</div>
  </Panel>;
}
function RoleDistribution({ data }: { data: ControlData }) { return <Panel title="User roles distribution">{data.users?.total ? <><div className="control-role-bar" role="img" aria-label={data.users.roles.map(r => `${roleNames[r.role]} ${r.count}`).join(', ')}>{data.users.roles.map((r,i) => <span key={r.role} className={`role-${i}`} style={{ flexGrow:r.count }} title={`${roleNames[r.role]}: ${r.count}`} />)}</div><div className="control-role-counts">{data.users.roles.map((r,i) => <div key={r.role}><span><i className={`role-${i}`} />{roleNames[r.role]}</span><strong>{r.count}</strong></div>)}</div></> : <Empty>{data.users ? 'No user records.' : 'User records unavailable.'}</Empty>}</Panel>; }
function Heatmap({ data }: { data: ControlData }) {
  const sources = [{label:'Email',events:data.services.find(s => s.label === 'Email delivery')?.events ?? null},{label:'AI',events:data.ai?.events ?? null},{label:'Parser',events:data.services.find(s => s.label === 'Parser')?.events ?? null},{label:'Storage',events:null},{label:'Reference reload',events:data.services.find(s => s.label === 'OIG reload')?.events ?? null}];
  const start = new Date(data.generatedAt).getTime()-864e5;
  return <Panel title="Integration errors (24h)" aside={<ShieldAlert size={17} />}><div className="control-heatmap">{sources.map(s => { const errors = s.events?.filter(e => !e.ok), counts = errors ? countBuckets(errors,start,24,36e5) : null; const max = Math.max(...counts ?? [],1); return <div className="control-heat-row" key={s.label}><span>{s.label}</span><div>{Array.from({length:24},(_,i) => { const count = counts?.[i]; return <span tabIndex={0} key={i} className={`heat-cell ${count == null ? 'unavailable' : count === 0 ? 'level-0' : count/max > 0.66 ? 'level-3' : count/max > 0.33 ? 'level-2' : 'level-1'}`} title={count == null ? `${s.label}: telemetry not connected` : `${new Date(start+i*36e5).toISOString().slice(11,16)} UTC · ${count} errors · ${count ? 'OPERATION_FAILED' : 'NONE'}`} aria-label={count == null ? `${s.label}, hour ${i+1}, unavailable` : `${s.label}, hour ${i+1}, ${count} errors`} />; })}</div></div>; })}</div><div className="control-legend"><span><i className="level-0" />0 errors</span><span><i className="level-3" />Most errors</span><span><i className="unavailable" />Not connected</span></div><p className="control-caption">Recorded outcomes by creation time; not a complete attempt log.</p></Panel>;
}
const when = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never';
function aiValue(d: ControlData) { return !d.ai ? 'Unavailable' : ({ connected: 'Connected', error: 'Error', no_calls: 'No calls yet', not_configured: 'Not configured' } as const)[d.ai.status]; }
function aiCaption(d: ControlData) { if (!d.ai) return 'AI monitoring unavailable'; if (d.ai.status === 'not_configured') return 'Claude API key not set · chart review and summaries use fallbacks'; return `Last success ${when(d.ai.lastSuccess)}${d.ai.status === 'error' ? ` · last error ${when(d.ai.lastError)}` : ''} · chart review + narrative`; }
function jobValue(d: ControlData) { return !d.jobs ? 'Unavailable' : d.jobs.lastOk == null ? 'No runs yet' : d.jobs.lastOk ? 'Healthy' : 'Last run failed'; }
function jobCaption(d: ControlData) { return d.jobs ? `Hourly · last run ${when(d.jobs.lastRun)} · next ${when(d.jobs.nextRun)}` : 'Job history unavailable'; }
export function ControlCenter() {
  const query = useQuery<ControlData>({ queryKey:['admin-control'], queryFn:() => request({action:'metrics'}), refetchInterval:60000 });
  const data = query.data;
  const { ctx } = useAuth();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return <div className="control-center"><Toaster position="bottom-right" richColors /><div className="control-header"><div><div className="control-breadcrumb">Admin Control Center <ChevronRight size={12} /> Overview</div><h1>{greeting}{ctx?.full_name ? `, ${ctx.full_name.split(' ')[0]}` : ''}</h1><p>Here's what's happening across all practices today.</p></div><div className="admin-overview-header-actions"><Link to="/admin/users" className="ui-control ui-primary flow-button flow-primary"><span>Manage staff</span><Users size={16} /></Link><div className="control-header-chips"><span><Users size={14} className="control-good" />Active users {number(data?.users?.active)}<small>24h</small></span><Link to="/admin/security"><ShieldAlert size={14} className="control-bad" />Security alerts —</Link><b className="control-production">Production</b></div></div></div>
    {query.isPending && <div className="admin-overview-loading" role="status" aria-label="Loading operational records"><div className="admin-overview-stats">{[0,1,2,3].map(value => <i key={value} />)}</div><div className="admin-loading-panels"><i /><i /></div><span className="sr-only">Loading operational records</span></div>}{query.error && <Panel title="Monitoring unavailable"><p role="alert">{query.error.message}</p><Button onClick={() => query.refetch()} className="mt-4">Try again</Button></Panel>}
    {data && <><OverviewStats data={data} /><div className="control-two-column admin-primary-charts"><AuditsPanel data={data} /><div className="control-stack"><AuditBreakdown data={data} /><OverviewActivity data={data} /></div></div><div className="control-kpi-grid admin-service-kpis"><KPI title="Audit engine" value={pct(data.auditRate)} caption="Success rate · Last 30 days" icon={Activity} events={data.audits} /><KPI title="AI service" value={aiValue(data)} caption={aiCaption(data)} icon={Bot} events={data.ai?.events ?? null} /><KPI title="Open support tickets" value={number(data.support?.open)} caption={data.support ? `${data.support.waiting} waiting for support` : 'Support records unavailable'} icon={LifeBuoy} events={null} /><KPI title="Background jobs" value={jobValue(data)} caption={jobCaption(data)} icon={Clock3} events={data.jobs?.events ?? null} /></div><div className="control-two-column"><Uploads data={data} /><div className="control-stack"><MfaPanel data={data} /><QuickActions data={data} /></div></div><LoginPanel /><div className="control-two-column control-bottom"><RoleDistribution data={data} /><Heatmap data={data} /></div><details className="control-data-status"><summary>Data availability · {data.unavailable.length} monitoring gaps</summary><ul>{data.unavailable.map(s => <li key={s}>{s}</li>)}</ul><p>Updated {new Date(data.generatedAt).toLocaleString()} · Aggregate records only</p></details></>}
  </div>;
}
