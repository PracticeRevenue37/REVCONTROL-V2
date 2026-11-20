import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ChevronDown,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  Search,
  Settings,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "@/lib/router-compat";
import { useAuth } from "@/lib/auth";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { Button, Modal } from "@/components/ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "./ThemeToggle";
import { Brand } from "./Brand";
import { useTheme } from "@/lib/theme";
import { DashboardFlowContext } from "@/components/ui/flow-button";
import { Logo } from "./Logo";
import { sidebarExpanded, sidebarStorageKey, workspaceShortcuts } from "./workspace-navigation";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export type WorkspaceItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  group: string;
  tour?: string;
};

/** Presentation-only navigation; existing route guards enforce account access. */
export function DashboardWorkspace({
  area,
  items,
  children,
  footer,
}: {
  area: "practice" | "staff";
  items: WorkspaceItem[];
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { ctx, session, signOut } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const userId = session?.user.id ?? ctx?.user_id;
  useEffect(() => {
    try { setExpanded(userId ? sidebarExpanded(localStorage.getItem(sidebarStorageKey(userId))) : false); }
    catch { setExpanded(false); }
  }, [userId]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const close = () => { if (media.matches) setDrawer(false); };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);
  const toggleSidebar = () => {
    const next = !expanded;
    setExpanded(next);
    try { if (userId) localStorage.setItem(sidebarStorageKey(userId), next ? "expanded" : "collapsed"); }
    catch { /* Navigation remains usable when browser storage is unavailable. */ }
  };
  const closeDrawer = () => { setDrawer(false); requestAnimationFrame(() => menuRef.current?.querySelector("button")?.focus()); };
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const systemReduceMotion = useReducedMotion();
  const { appearance } = useTheme();
  const reduceMotion = systemReduceMotion || appearance.reduceMotion;
  const base = area === "practice" ? "/app" : "/admin";
  const profile = area === "practice" ? "/app/settings?tab=profile" : "/admin/account";
  const settings =
    area === "practice"
      ? "/app/settings"
      : ctx?.role === "admin"
        ? "/admin/settings"
        : "/admin/account";
  const help =
    area === "practice"
      ? "/app/support"
      : ctx?.role === "coder"
        ? "/admin/account"
        : "/admin/support";
  const hasSettings = items.some((item) => item.to === settings);
  const hasHelp = items.some((item) => item.to === help);
  const active = [...items]
    .sort((a, b) => b.to.length - a.to.length)
    .find(
      (item) => pathname === item.to || (item.to !== base && pathname.startsWith(`${item.to}/`)),
    );
  const shortcuts = workspaceShortcuts(area, items);
  const name = ctx?.full_name || "My account";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  useEffect(() => {
    setDrawer(false);
    setSearchOpen(false);
    setQuery("");
  }, [pathname]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const logOut = () => {
    void signOut().then(() => nav("/login"));
  };
  const accountMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="workspace-account" aria-label="Open account menu">
          <span className="workspace-avatar">{initials}</span>
          <span className="workspace-account-copy">
            <strong>
              {name}
              {area !== "practice" && ctx?.role && (
                <span className="workspace-role-badge">
                  {ctx.role === "admin" ? "Admin" : ctx.role.replaceAll("_", " ")}
                </span>
              )}
            </strong>
            <small>{session?.user.email || ctx?.role?.replaceAll("_", " ")}</small>
          </span>
          <ChevronDown size={14} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="workspace-popover" align="end" sideOffset={10}>
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => nav(profile)}>
          <UserRound />
          {area === "staff" ? "My account" : "Profile"}
        </DropdownMenuItem>
        {!hasSettings && settings !== profile && (
          <DropdownMenuItem onSelect={() => nav(settings)}>
            <Settings />
            Settings
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <ThemeToggle className="workspace-account-theme" />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logOut}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const navigation = (links: WorkspaceItem[], label: string, showTooltips: boolean) => (
    <nav aria-label={label} className="workspace-navigation">
      {links.map((item) => (
        <Tooltip key={item.to} {...(!showTooltips ? { open: false } : {})}>
          <TooltipTrigger asChild>
            <NavLink to={item.to} end={item.to === base} className="workspace-nav-link"
              aria-label={item.label} data-tour={item.tour}
              data-active={active?.to === item.to} onClick={() => { if (drawer) closeDrawer(); }}>
              <span className="workspace-nav-icon"><item.icon size={18} strokeWidth={1.75} /></span>
              <span className="workspace-nav-label">{item.label}</span>
            </NavLink>
          </TooltipTrigger>
          {showTooltips && <TooltipContent side="right" className="workspace-sidebar-tooltip">{item.label}</TooltipContent>}
        </Tooltip>
      ))}
    </nav>
  );
  const sidebar = (mobile = false) => (
    <div className="workspace-sidebar-nav" data-expanded={mobile || expanded}>
      <div className="workspace-sidebar-logo">
        {mobile || expanded ? <Brand to={base} size="drawer" ariaLabel="RevControl home" />
          : <Link to={base} aria-label="RevControl home"><Logo variant="icon" size="sm" /></Link>}
      </div>
      <Button variant="ghost" className="workspace-sidebar-toggle" aria-label={mobile ? "Collapse menu" : expanded ? "Collapse sidebar" : "Expand sidebar"}
        aria-expanded={mobile || expanded} onClick={mobile ? closeDrawer : toggleSidebar}><Menu size={18} /></Button>
      <div className="workspace-main-panel">
        <p className="workspace-pages-label">PAGES</p>
        {navigation(items, `${area === "practice" ? "Practice" : "Staff"} navigation`, !mobile && !expanded)}
      </div>
      {shortcuts.length > 0 && <div className="workspace-shortcuts">
        <div className="workspace-shortcuts-panel">
          <p className="workspace-shortcuts-label">SHORTCUTS</p>
          {navigation(shortcuts, "Shortcuts", false)}
        </div>
      </div>}
      {area === "staff" && ctx?.role === "coder" ? <a className="workspace-support-fallback" href={`mailto:${SUPPORT_EMAIL}`} title="Email support"><HelpCircle size={18} /><span>Help & support</span></a>
        : !hasHelp && help !== profile && <Link className="workspace-support-fallback" to={help} title="Help & support"><HelpCircle size={18} /><span>Help & support</span></Link>}
      <Button variant="ghost" className="workspace-sidebar-signout" title="Sign out" aria-label="Sign out" onClick={logOut}><LogOut size={18} /><span>Sign out</span></Button>
    </div>
  );
  return (
    <DashboardFlowContext.Provider value={true}>
      <TooltipProvider delayDuration={200}><div className="workspace-stage">
        <div
          className={`workspace-shell ${area === "practice" ? "practice-shell dashboard-shell" : `admin-shell ${ctx?.role === "admin" ? "control-admin-shell" : ""}`}`}
          data-sidebar-expanded={expanded}
        >
          <a className="a11y-skip-link" href="#workspace-main">Skip to main content</a>
          <header className="workspace-header no-print" data-scrolled={scrolled}>
            <div className="workspace-brand" ref={menuRef}>
              <Button
                variant="ghost"
                className="workspace-mobile-toggle"
                aria-label="Open menu"
                aria-expanded={drawer}
                onClick={() => setDrawer(true)}
              >
                <Menu size={20} />
              </Button>
              <Brand to={base} size="workspace" ariaLabel="RevControl home" />
            </div>
            <div className="workspace-header-actions">
              <div className="workspace-tools">
                <Button
                  variant="ghost"
                  aria-label="Search pages"
                  title="Search pages"
                  onClick={() => setSearchOpen(true)}
                >
                  <Search size={19} />
                </Button>
              </div>
              {accountMenu}
            </div>
          </header>
          <aside className="workspace-sidebar no-print" aria-label="Sidebar">{sidebar()}</aside>
          <div className="workspace-content">
            <main
              id="workspace-main"
              tabIndex={-1}
              className={`workspace-main audit-dashboard ${area === "staff" ? "admin-main admin-dashboard" : ""}`}
            >
              <motion.div
                key={pathname}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                {children}
              </motion.div>
            </main>
            {footer}
          </div>
          <Modal open={drawer} onClose={closeDrawer} title="Navigation">
            <div className={`workspace-drawer workspace-drawer-${area}`}>
              {sidebar(true)}
            </div>
          </Modal>
          <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Search pages">
            <div className="workspace-search">
              <Search size={18} />
              <input
                autoFocus
                aria-label="Search workspace pages"
                placeholder="Find a page…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <div className="workspace-search-results">
              {items
                .filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
                .map((item) => (
                  <Link key={item.to} to={item.to} onClick={() => setSearchOpen(false)}>
                    <item.icon size={18} />
                    <span>
                      {item.label}
                      <small>{item.group}</small>
                    </span>
                    <ChevronRight size={15} />
                  </Link>
                ))}
              {!items.some((item) => item.label.toLowerCase().includes(query.toLowerCase())) && (
                <p>No matching pages</p>
              )}
            </div>
          </Modal>
        </div>
      </div></TooltipProvider>
    </DashboardFlowContext.Provider>
  );
}
