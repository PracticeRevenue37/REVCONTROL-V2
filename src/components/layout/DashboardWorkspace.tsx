import { useEffect, useState, type ReactNode } from "react";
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
  X,
  type LucideIcon,
} from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "@/lib/router-compat";
import { useAuth } from "@/lib/auth";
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
  const active = [...items]
    .sort((a, b) => b.to.length - a.to.length)
    .find(
      (item) => pathname === item.to || (item.to !== base && pathname.startsWith(`${item.to}/`)),
    );
  const groups = ["Operations", "Review", "Data", "Settings"].filter((group) =>
    items.some((item) => item.group === group),
  );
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
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => nav(settings)}>
          <Settings />
          Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logOut}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const navigation = (mobile = false) => (
    <nav
      aria-label={
        mobile ? "Mobile navigation" : `${area === "practice" ? "Practice" : "Staff"} navigation`
      }
      className="workspace-navigation"
    >
      {groups.map((group) => (
        <div className="workspace-nav-group" key={group}>
          <p className="workspace-group-label" title={group}>
            {group}
          </p>
          {items
            .filter((item) => item.group === group)
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === base}
                className="workspace-nav-link"
                aria-label={item.label}
                title={!mobile ? item.label : undefined}
                data-tour={!mobile ? item.tour : undefined}
                onClick={() => setDrawer(false)}
              >
                <item.icon size={19} strokeWidth={1.75} />
                <span>{item.label}</span>
                {active?.to === item.to && (
                  <i className="workspace-active-marker" aria-hidden="true" />
                )}
              </NavLink>
            ))}
        </div>
      ))}
    </nav>
  );
  return (
    <DashboardFlowContext.Provider value={true}>
      <div className="workspace-stage">
        <div
          className={`workspace-shell ${area === "practice" ? "practice-shell dashboard-shell" : `admin-shell ${ctx?.role === "admin" ? "control-admin-shell" : ""}`}`}
        >
          <header className="workspace-header no-print" data-scrolled={scrolled}>
            <div className="workspace-brand">
              <Button
                variant="ghost"
                className="workspace-mobile-toggle"
                aria-label="Open menu"
                aria-expanded={drawer}
                onClick={() => setDrawer(true)}
              >
                <Menu size={20} />
              </Button>
              <Brand to={base} />
            </div>
            <nav className="workspace-topnav" aria-label="Top navigation">
              {items.slice(0, 6).map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === base}
                  className="workspace-topnav-link"
                >
                  <span>{item.label}</span>
                  {active?.to === item.to && (
                    <motion.i
                      layoutId="workspace-top-active"
                      transition={{ duration: reduceMotion ? 0 : 0.22 }}
                    />
                  )}
                </NavLink>
              ))}
            </nav>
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
                <Button
                  variant="ghost"
                  aria-label="Help and support"
                  title="Help and support"
                  onClick={() => nav(help)}
                >
                  <HelpCircle size={19} />
                </Button>
              </div>
              {accountMenu}
            </div>
          </header>
          <aside className="workspace-sidebar no-print">
            <div className="workspace-theme-pill">
              <ThemeToggle />
            </div>
            <div className="workspace-nav-pill">{navigation()}</div>
            <div className="workspace-bottom-pill">
              <Link to={help} title="Help & support" aria-label="Help & support">
                <HelpCircle size={19} />
              </Link>
              <Button variant="ghost" onClick={logOut} title="Sign out" aria-label="Sign out">
                <LogOut size={19} />
              </Button>
            </div>
          </aside>
          <div className="workspace-content">
            <main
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
          <Modal open={drawer} onClose={() => setDrawer(false)} title="Navigation">
            <div className={`workspace-drawer workspace-drawer-${area}`}>
              <div className="workspace-drawer-brand">
                <Brand to={base} />
                <Button variant="ghost" onClick={() => setDrawer(false)} aria-label="Close menu">
                  <X size={20} />
                </Button>
              </div>
              <ThemeToggle />
              {navigation(true)}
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
      </div>
    </DashboardFlowContext.Provider>
  );
}
