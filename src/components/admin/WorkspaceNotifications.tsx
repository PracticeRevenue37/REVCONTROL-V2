import { useState } from 'react';
import { Bell, Bot, Clock3, LifeBuoy } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Link } from '@/lib/router-compat';
import type { ControlData } from '@/lib/admin/control-center';

/** Read only the already-loaded overview cache; never starts another monitoring request. */
export function WorkspaceNotifications() {
  const { data } = useQuery<ControlData>({ queryKey: ['admin-control'], enabled: false });
  const [read, setRead] = useState<string[]>([]);
  const events = [
    ...(data?.ai?.status === 'error' && data.ai.lastError ? [{ id: `ai-${data.ai.lastError}`, title: 'AI call failed', at: data.ai.lastError, to: '/admin', icon: Bot }] : []),
    ...(data?.jobs?.lastOk === false && data.jobs.lastRun ? [{ id: `job-${data.jobs.lastRun}`, title: 'Background job failed', at: data.jobs.lastRun, to: '/admin', icon: Clock3 }] : []),
    ...(data?.support?.waiting ? [{ id: `support-${data.support.waiting}`, title: `${data.support.waiting} support requests waiting`, at: data.generatedAt, to: '/admin/support', icon: LifeBuoy }] : []),
  ];
  const unread = events.filter(event => !read.includes(event.id));
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" aria-label="Notifications" title="Notifications"><Bell size={19} />{unread.length > 0 && <span className="admin-unread-dot" />}</Button></DropdownMenuTrigger>
    <DropdownMenuContent className="admin-notifications dashboard-flow-scope" align="end" sideOffset={12}>
      <div className="admin-notifications-heading"><strong>Notifications</strong><Button variant="ghost" disabled={!unread.length} onClick={() => setRead(events.map(event => event.id))}>Mark all as read</Button></div>
      {['Today', 'Earlier'].map(group => {
        const rows = events.filter(event => (new Date(event.at).toDateString() === new Date().toDateString()) === (group === 'Today'));
        return rows.length > 0 && <section key={group}><h3>{group}</h3>{rows.map(event => <Link key={event.id} to={event.to} onClick={() => setRead(current => [...current, event.id])}><span className="admin-event-icon"><event.icon size={17} /></span><span>{event.title}<small>{new Date(event.at).toLocaleString()}</small></span>{!read.includes(event.id) && <i className="admin-unread-dot" />}</Link>)}</section>;
      })}
      {!events.length && <div className="admin-notification-empty"><Bell size={24} /><p>{data ? 'No recorded updates' : 'Monitoring updates unavailable'}</p></div>}
    </DropdownMenuContent></DropdownMenu>;
}