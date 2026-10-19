import { useEffect, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronDown, ChevronRight, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings, UserRound, X, type LucideIcon } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from '@/lib/router-compat';
import { useAuth } from '@/lib/auth';
import { Button, Modal } from '@/components/ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ThemeToggle } from './ThemeToggle';
import { Brand } from './Brand';
import { useTheme } from '@/lib/theme';

export type WorkspaceItem = { to: string; label: string; icon: LucideIcon; group: string; tour?: string };

/** Presentation-only navigation. No record search or permission decisions happen here. */
export function DashboardWorkspace({ area, items, children, footer }: { area: 'practice' | 'staff'; items: WorkspaceItem[]; children: ReactNode; footer?: ReactNode }) {
  const { ctx, signOut } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const systemReduceMotion = useReducedMotion();
  const { appearance } = useTheme();
  const reduceMotion = systemReduceMotion || appearance.reduceMotion;
  const base = area === 'practice' ? '/app' : '/admin';
  const profile = area === 'practice' ? '/app/settings?tab=profile' : '/admin/account';
  const settings = area === 'practice' ? '/app/settings' : ctx?.role === 'admin' ? '/admin/settings' : '/admin/account';
  const storageKey = `revlens-sidebar:${area}`;
  const active = [...items].sort((a, b) => b.to.length - a.to.length).find(item => pathname === item.to || (item.to !== base && pathname.startsWith(`${item.to}/`)));
  const pageTitle = active?.label ?? (pathname.includes('account') ? 'My account' : pathname.includes('assistant') ? 'Audit Guide' : pathname.includes('security') ? 'Security center' : 'Workspace');
  const groups = [...new Set(items.map(item => item.group))];
  const name = ctx?.full_name || 'My account';
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  useEffect(() => { try { setCollapsed(localStorage.getItem(storageKey) === 'collapsed'); } catch { /* device preference is optional */ } }, [storageKey]);
  useEffect(() => { setDrawer(false); setSearchOpen(false); setQuery(''); }, [pathname]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(value => !value); } if (event.key === 'Escape') setDrawer(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (!drawer) return; const previous = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = previous; }; }, [drawer]);
  const toggle = () => setCollapsed(value => { const next = !value; try { localStorage.setItem(storageKey, next ? 'collapsed' : 'expanded'); } catch { /* device preference is optional */ } return next; });
  const accountMenu = (compact = false) => <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" className={compact ? 'workspace-avatar-button' : 'workspace-account'} aria-label="Open account menu"><span className="workspace-avatar">{initials}</span>{!compact && <><span className="workspace-account-copy"><strong>{name}</strong><small>{ctx?.role?.replaceAll('_', ' ')}</small></span><ChevronDown size={15} /></>}</Button></DropdownMenuTrigger><DropdownMenuContent className="workspace-popover" align="end" sideOffset={10}><DropdownMenuLabel>{name}</DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => nav(profile)}><UserRound />Profile</DropdownMenuItem><DropdownMenuItem onSelect={() => nav(settings)}><Settings />Settings</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => { void signOut().then(() => nav('/login')); }}><LogOut />Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
  const navigation = (mobile = false) => <>
    <div className="workspace-brand"><Brand to={base} /><span className="workspace-brand-symbol" aria-hidden="true"><img src="/favicon.png?v=revlens" alt="" /></span>{mobile && <Button variant="ghost" onClick={() => setDrawer(false)} aria-label="Close menu"><X size={19} /></Button>}</div>
    <div className="workspace-org"><span className="workspace-org-avatar">{area === 'practice' ? ctx?.org_name?.slice(0, 1) || 'P' : 'R'}</span><span><strong>{area === 'practice' ? ctx?.org_name || 'Practice workspace' : 'Staff workspace'}</strong><small>{area === 'practice' ? 'Practice portal' : 'Internal operations'}</small></span></div>
    <nav aria-label={area === 'practice' ? 'Practice navigation' : 'Staff navigation'} className="workspace-navigation">{groups.map(group => { const containsActive = items.some(item => item.group === group && item.to === active?.to); const expanded = !closedGroups.includes(group) || containsActive; return <div className="workspace-nav-group" key={group}><Button variant="ghost" className="workspace-group-label" aria-expanded={expanded} onClick={() => setClosedGroups(values => values.includes(group) ? values.filter(value => value !== group) : [...values, group])}>{group}<ChevronDown size={12} className={expanded ? '' : 'workspace-chevron-closed'} /></Button><div className={`workspace-group-items ${expanded ? '' : 'workspace-group-closed'}`}>{items.filter(item => item.group === group).map(item => <NavLink key={item.to} to={item.to} end={item.to === base} className="workspace-nav-link" title={collapsed && !mobile ? item.label : undefined} aria-label={item.label} data-tour={item.tour} onClick={() => setDrawer(false)}><item.icon size={19} /><span>{item.label}</span>{active?.to === item.to && <motion.i layoutId={mobile ? 'workspace-mobile-active' : 'workspace-active'} className="workspace-active-marker" transition={{ duration: reduceMotion ? 0 : .22 }} />}</NavLink>)}</div></div>; })}</nav>
    <div className="workspace-sidebar-bottom">{accountMenu()}<Link to={base === '/app' ? '/app/support' : ctx?.role === 'coder' ? '/admin/account' : '/admin/support'} className="workspace-help">{area === 'practice' ? 'Help & support' : 'Account & support'}<ChevronRight size={14} /></Link></div>
  </>;
  return <div className={`workspace-shell ${area === 'practice' ? 'practice-shell dashboard-shell' : `admin-shell ${ctx?.role === 'admin' ? 'control-admin-shell' : ''}`} ${collapsed ? 'workspace-collapsed' : ''}`}>
    <aside className="workspace-sidebar no-print">{navigation()}</aside>
    <div className="workspace-content"><header className="workspace-header no-print"><div className="workspace-header-left"><Button variant="ghost" className="workspace-desktop-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggle}>{collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</Button><Button variant="ghost" className="workspace-mobile-toggle" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={20} /></Button><div className="workspace-breadcrumb"><span>{area === 'practice' ? 'Practice portal' : 'Administration'}</span><ChevronRight size={13} /><strong>{pageTitle}</strong></div></div><div className="workspace-header-actions"><Button variant="ghost" className="workspace-search-trigger" aria-label="Search pages" onClick={() => { setQuery(''); setSearchOpen(true); }}><Search size={17} /><span>Search pages</span><kbd>⌘ K</kbd></Button><ThemeToggle />{accountMenu(true)}</div></header>
      <main className={`workspace-main audit-dashboard ${area === 'staff' ? 'admin-main admin-dashboard' : ''}`}><motion.div key={pathname} initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }}>{children}</motion.div></main>{footer}
    </div>
    <Modal open={drawer} onClose={() => setDrawer(false)} title="Navigation"><div className={`workspace-drawer workspace-drawer-${area}`}>{navigation(true)}</div></Modal>
    <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Search pages"><div className="workspace-search"><Search size={18} /><input autoFocus aria-label="Search workspace pages" placeholder="Find a page…" value={query} onChange={event => setQuery(event.target.value)} /></div><div className="workspace-search-results">{items.filter(item => item.label.toLowerCase().includes(query.toLowerCase())).map(item => <Link key={item.to} to={item.to} onClick={() => setSearchOpen(false)}><item.icon size={18} /><span>{item.label}<small>{item.group}</small></span><ChevronRight size={15} /></Link>)}{!items.some(item => item.label.toLowerCase().includes(query.toLowerCase())) && <p>No matching pages</p>}</div></Modal>
  </div>;
}