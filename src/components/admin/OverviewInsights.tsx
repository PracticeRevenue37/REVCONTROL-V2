import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Activity, FileCheck2, LifeBuoy, Users } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Card, Button } from '@/components/ui';
import { Link } from '@/lib/router-compat';
import { useTheme } from '@/lib/theme';
import type { ControlData } from '@/lib/admin/control-center';

function AnimatedNumber({ value }: { value: number | null | undefined }) {
  const reduced = useReducedMotion();
  const { appearance } = useTheme();
  const [display, setDisplay] = useState(value ?? 0);
  useEffect(() => {
    if (value == null || reduced || appearance.reduceMotion) { setDisplay(value ?? 0); return; }
    let frame = 0;
    const start = performance.now();
    const step = (time: number) => { const progress = Math.min((time - start) / 550, 1); setDisplay(Math.round(value * (1 - (1 - progress) ** 3))); if (progress < 1) frame = requestAnimationFrame(step); };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced, appearance.reduceMotion]);
  return <><span aria-hidden="true">{value == null ? 'Unavailable' : display.toLocaleString()}</span><span className="sr-only">{value == null ? 'Unavailable' : value.toLocaleString()}</span></>;
}
export function OverviewStats({ data }: { data: ControlData }) {
  const reduced = useReducedMotion();
  const { appearance } = useTheme();
  const stats = [
    { label: 'Total users', value: data.users?.total, note: 'All account roles', icon: Users },
    { label: 'Finished audit runs', value: data.audits?.length, note: 'Completed & failed · Last 30 days', icon: FileCheck2 },
    { label: 'Recorded uploads', value: data.uploads?.length, note: 'Last 30 days', icon: Activity },
    { label: 'Open support tickets', value: data.support?.open, note: data.support ? `${data.support.waiting} waiting for support` : 'Support records unavailable', icon: LifeBuoy },
  ];
  return <div className="admin-overview-stats">{stats.map((stat, index) => <motion.section key={stat.label} className={`dash-metric admin-overview-stat ${index === 0 ? 'admin-stat-highlight' : ''}`} initial={reduced || appearance.reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2, delay: index * .04 }}><div><span>{stat.label}</span><span className="dash-metric-icon"><stat.icon size={18} /></span></div><strong><AnimatedNumber value={stat.value} /></strong><small>{stat.note}</small></motion.section>)}</div>;
}
export function AuditBreakdown({ data }: { data: ControlData }) {
  const rows = data.audits ? [{ name: 'Completed', value: data.audits.filter(event => event.ok).length, color: 'var(--workspace-accent)' }, { name: 'Failed', value: data.audits.filter(event => !event.ok).length, color: 'var(--workspace-ink)' }] : [];
  return <Card title="Audit outcomes" subtitle="Finished runs · Last 30 days"><div className="admin-donut">{rows.some(row => row.value) ? <><ResponsiveContainer width="100%" height={210}><PieChart><Pie data={rows} dataKey="value" innerRadius={72} outerRadius={94} paddingAngle={4} stroke="none" isAnimationActive={false}>{rows.map(row => <Cell key={row.name} fill={row.color} />)}</Pie><Tooltip content={({ active, payload }) => active && payload?.length ? <div className="control-chart-tip">{payload[0].name}: {payload[0].value}</div> : null} /></PieChart></ResponsiveContainer><div className="admin-donut-total"><strong>{data.audits?.length}</strong><span>audit runs</span></div></> : <div className="control-empty"><FileCheck2 size={25} /><p>{data.audits ? 'No finished audits yet' : 'Audit records unavailable'}</p></div>}</div><div className="admin-donut-legend">{rows.map(row => <span key={row.name} data-outcome={row.name}><i />{row.name}<strong>{row.value}</strong></span>)}</div></Card>;
}
export function OverviewActivity({ data }: { data: ControlData }) {
  const [search, setSearch] = useState('');
  const [failedOnly, setFailedOnly] = useState(false);
  const records = [
    ...(data.audits ?? []).map((event, index) => ({ id: `audit-${index}`, at: event.at, title: event.ok ? 'Audit completed' : 'Audit failed', ok: event.ok, icon: FileCheck2 })),
    ...(data.uploads ?? []).map((event, index) => ({ id: `upload-${index}`, at: event.at, title: `${event.type} upload recorded`, ok: true, icon: Activity })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const rows = records.filter(event => event.title.toLowerCase().includes(search.toLowerCase()) && (!failedOnly || !event.ok)).slice(0, 8);
  return <Card title="Recent activity" actions={<Link to="/admin/audit-log">View audit log</Link>}><div className="admin-activity-controls"><input aria-label="Search recent activity" placeholder="Search activity…" value={search} onChange={event => setSearch(event.target.value)} /><Button variant="secondary" aria-pressed={failedOnly} onClick={() => setFailedOnly(value => !value)}>Failed only</Button></div>{rows.length ? <ol className="admin-activity-feed">{rows.map(event => <li key={event.id}><span className="admin-event-icon" data-failed={!event.ok}><event.icon size={17} /></span><span><strong>{event.title}</strong><small>{new Date(event.at).toLocaleString()}</small></span><time dateTime={event.at}>{relative(event.at)}</time></li>)}</ol> : <div className="control-empty"><Activity size={24} /><p>{records.length ? 'No matching activity' : 'No recorded activity'}</p></div>}</Card>;
}
function relative(at: string) { const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60000)); return minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`; }