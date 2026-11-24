/**
 * Global search registry — single source of truth for the app-wide search.
 *
 * How to keep new features searchable:
 * - Pages are indexed automatically from the sidebar `items` passed to
 *   DashboardWorkspace, so any new sidebar page appears in search with no
 *   extra work (and only for roles that can see it).
 * - To add a section, setting or action, append an entry to EXTRA_ENTRIES
 *   below. Set `page` to the route that must be visible in the user's
 *   sidebar; the entry is hidden from users who cannot open that page.
 * - Set `anchor` to a stable element id on the target page to scroll to and
 *   highlight that section after navigation.
 */
import {
  Bell,
  Building2,
  Database,
  HeartPulse,
  LifeBuoy,
  ListChecks,
  LockKeyhole,
  LogOut,
  Palette,
  Plug,
  ShieldCheck,
  UserRound,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

export type SearchCategory = "Pages" | "Sections" | "Settings" | "Actions";

export type SearchEntry = {
  id: string;
  title: string;
  keywords: string[];
  category: SearchCategory;
  /** Route to open; may include a query string. */
  to: string;
  /** Optional element id on the target page to scroll to and highlight. */
  anchor?: string;
  /** Small gray path shown under the title, e.g. "Dashboard › Login activity". */
  breadcrumb: string;
  icon?: LucideIcon;
  /** Named client-side action instead of plain navigation. */
  action?: "signOut";
};

type ExtraEntry = Omit<SearchEntry, "category" | "breadcrumb"> & {
  category: Exclude<SearchCategory, "Pages">;
  /** Sidebar route that must be visible for this entry to appear. */
  page: string;
  /** Breadcrumb prefix, e.g. "Settings"; entry id is appended automatically. */
  trail: string;
};

const EXTRA_ENTRIES: ExtraEntry[] = [
  // Practice settings tabs (visible when /app/settings is in the sidebar)
  { id: "settings-profile", title: "My profile", keywords: ["name", "email", "account"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=profile", icon: UserRound },
  { id: "settings-security", title: "Security & password", keywords: ["password", "change password", "mfa", "two-step", "2fa", "login", "authenticator"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=security", icon: ShieldCheck },
  { id: "settings-notifications", title: "Notifications", keywords: ["email alerts", "reminders"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=notifications", icon: Bell },
  { id: "settings-appearance", title: "Appearance", keywords: ["theme", "dark mode", "light mode", "contrast", "motion"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=appearance", icon: Palette },
  { id: "settings-practice", title: "Practice profile", keywords: ["organization", "clinic", "npi", "tax"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=practice", icon: Building2 },
  { id: "settings-team", title: "Team & roles", keywords: ["members", "invite", "staff", "seats", "permissions"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=team", icon: Users },
  { id: "settings-connections", title: "Connections", keywords: ["nextech", "pm system", "integration", "data feed", "availity"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=connections", icon: Plug },
  { id: "settings-privacy", title: "Data & privacy", keywords: ["phi", "retention", "export", "delete"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=privacy", icon: Database },
  { id: "settings-help", title: "Help", keywords: ["support", "contact"], category: "Settings", page: "/app/settings", trail: "Settings", to: "/app/settings?tab=help", icon: LifeBuoy },
  // Staff account (visible when /admin/account is in the sidebar)
  { id: "account-profile", title: "My account", keywords: ["profile", "email", "name"], category: "Settings", page: "/admin/account", trail: "Staff", to: "/admin/account", icon: UserRound },
  { id: "account-security", title: "Security & password", keywords: ["password", "change password", "mfa", "two-step", "2fa", "authenticator"], category: "Settings", page: "/admin/account", trail: "Staff", to: "/admin/account", icon: ShieldCheck },
  // Admin dashboard sections (anchors on the Control Center)
  { id: "section-login-activity", title: "Login activity", keywords: ["signins", "sign in", "logins", "failed logins", "sessions"], category: "Sections", page: "/admin", trail: "Dashboard", to: "/admin", anchor: "login-activity", icon: LockKeyhole },
  { id: "section-quick-actions", title: "Quick admin actions", keywords: ["shortcuts", "admin actions"], category: "Sections", page: "/admin", trail: "Dashboard", to: "/admin", anchor: "quick-admin-actions", icon: Zap },
  { id: "section-service-health", title: "Service health", keywords: ["status", "uptime", "engine", "ai service"], category: "Sections", page: "/admin", trail: "Dashboard", to: "/admin", anchor: "service-health", icon: HeartPulse },
  { id: "section-background-jobs", title: "Background jobs · audit queue", keywords: ["queue", "jobs", "workers", "audit queue"], category: "Sections", page: "/admin", trail: "Dashboard", to: "/admin", anchor: "background-jobs", icon: ListChecks },
  // Actions
  { id: "action-sign-out", title: "Sign out", keywords: ["logout", "log out", "exit"], category: "Actions", page: "__any__", trail: "Actions", to: "", action: "signOut", icon: LogOut },
];

export type WorkspaceNavItem = { to: string; label: string; icon: LucideIcon; group: string };

/** Build the searchable entries for one workspace; pages come from the visible sidebar items. */
export function buildSearchIndex(items: WorkspaceNavItem[]): SearchEntry[] {
  const pages: SearchEntry[] = items.map((item) => ({
    id: `page:${item.to}`,
    title: item.label,
    keywords: [item.group, item.to.replace(/^\/(app|admin)\/?/, "").replaceAll("-", " ")],
    category: "Pages",
    to: item.to,
    breadcrumb: item.group,
    icon: item.icon,
  }));
  const visible = new Set(items.map((item) => item.to));
  const extras = EXTRA_ENTRIES.filter((entry) => entry.page === "__any__" || visible.has(entry.page)).map(
    ({ page: _page, trail, ...entry }) => ({ ...entry, breadcrumb: `${trail} › ${entry.title}` }),
  );
  return [...pages, ...extras];
}

/** Letters of `needle` appear in order inside `haystack` (typo-tolerant fallback). */
function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const char of haystack) {
    if (char === needle[i]) i += 1;
    if (i === needle.length) return true;
  }
  return needle.length > 0 && i === needle.length;
}

/** 0 = no match; higher = better. Exact > prefix > substring > keyword > breadcrumb > fuzzy. */
export function scoreEntry(entry: SearchEntry, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const title = entry.title.toLowerCase();
  if (title === q) return 100;
  if (title.startsWith(q)) return 80;
  if (title.includes(q)) return 60;
  const keywords = entry.keywords.map((k) => k.toLowerCase());
  if (keywords.some((k) => k === q || k.startsWith(q))) return 40;
  if (keywords.some((k) => k.includes(q))) return 30;
  if (entry.breadcrumb.toLowerCase().includes(q)) return 20;
  const compact = q.replace(/\s+/g, "");
  if (compact.length >= 3 && isSubsequence(compact, title.replace(/\s+/g, ""))) return 10;
  return 0;
}

/** Matching entries, best first, capped per search. */
export function searchEntries(entries: SearchEntry[], query: string, limit = 20): SearchEntry[] {
  return entries
    .map((entry) => ({ entry, score: scoreEntry(entry, query) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit)
    .map((result) => result.entry);
}

/** Group results by category, preserving the category order below. */
export function groupResults(results: SearchEntry[]): [SearchCategory, SearchEntry[]][] {
  const order: SearchCategory[] = ["Pages", "Sections", "Settings", "Actions"];
  return order
    .map((category) => [category, results.filter((entry) => entry.category === category)] as [SearchCategory, SearchEntry[]])
    .filter(([, entries]) => entries.length > 0);
}

/** Recent searches: keep the 5 most recently opened entry ids, newest first. */
export function pushRecent(list: string[], id: string, max = 5): string[] {
  return [id, ...list.filter((existing) => existing !== id)].slice(0, max);
}

const recentKey = (userId: string | undefined) => `ucb-search-recent:${userId ?? "anon"}`;

export function loadRecent(userId: string | undefined): string[] {
  try {
    const raw = localStorage.getItem(recentKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function saveRecent(userId: string | undefined, id: string): void {
  try {
    localStorage.setItem(recentKey(userId), JSON.stringify(pushRecent(loadRecent(userId), id)));
  } catch {
    // Search still works when browser storage is unavailable.
  }
}

export function clearRecent(userId: string | undefined): void {
  try {
    localStorage.removeItem(recentKey(userId));
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
