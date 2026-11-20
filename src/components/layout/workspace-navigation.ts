export function sidebarStorageKey(userId: string) {
  return `ucb-sidebar:${userId}`;
}

export function sidebarExpanded(value: string | null) {
  return value === "expanded";
}

export function workspaceShortcuts<T extends { to: string }>(area: "practice" | "staff", items: T[]) {
  const paths = area === "practice"
    ? ["/app/upload", "/app/audits", "/app/support"]
    : ["/admin/support", "/admin/qa", "/admin/orgs"];
  return paths.flatMap((path) => items.filter((item) => item.to === path));
}