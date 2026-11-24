import { describe, expect, it } from "vitest";
import { LayoutDashboard, Settings } from "lucide-react";
import {
  buildSearchIndex,
  groupResults,
  pushRecent,
  scoreEntry,
  searchEntries,
  type WorkspaceNavItem,
} from "@/lib/search-index";

const items: WorkspaceNavItem[] = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, group: "Overview" },
  { to: "/app/settings", label: "Settings", icon: Settings, group: "Account" },
];

describe("buildSearchIndex", () => {
  it("indexes every sidebar page automatically", () => {
    const entries = buildSearchIndex(items);
    expect(entries.filter((e) => e.category === "Pages").map((e) => e.title)).toEqual(["Dashboard", "Settings"]);
  });

  it("gates settings entries on the settings page being visible", () => {
    const withSettings = buildSearchIndex(items);
    expect(withSettings.some((e) => e.id === "settings-security")).toBe(true);
    const withoutSettings = buildSearchIndex(items.filter((i) => i.to !== "/app/settings"));
    expect(withoutSettings.some((e) => e.id === "settings-security")).toBe(false);
  });

  it("gates admin sections on the admin dashboard being visible", () => {
    expect(buildSearchIndex(items).some((e) => e.id === "section-login-activity")).toBe(false);
    const admin = buildSearchIndex([{ to: "/admin", label: "Dashboard", icon: LayoutDashboard, group: "Overview" }]);
    expect(admin.some((e) => e.id === "section-login-activity")).toBe(true);
  });

  it("always offers the sign-out action", () => {
    expect(buildSearchIndex(items).some((e) => e.action === "signOut")).toBe(true);
  });
});

describe("scoreEntry", () => {
  const entries = buildSearchIndex(items);
  const security = entries.find((e) => e.id === "settings-security")!;
  const dashboard = entries.find((e) => e.id === "page:/app")!;

  it("ranks exact and prefix matches above substring and keyword matches", () => {
    expect(scoreEntry(dashboard, "dashboard")).toBe(100);
    expect(scoreEntry(dashboard, "dash")).toBe(80);
    expect(scoreEntry(dashboard, "board")).toBe(60);
    expect(scoreEntry(security, "password")).toBe(60); // title substring beats keyword match
    expect(scoreEntry(security, "2fa")).toBe(40);
  });

  it("finds entries through keyword synonyms", () => {
    expect(scoreEntry(security, "mfa")).toBeGreaterThan(0);
    expect(scoreEntry(security, "two-step")).toBeGreaterThan(0);
  });

  it("tolerates typos through subsequence matching", () => {
    const admin = buildSearchIndex([{ to: "/admin", label: "Dashboard", icon: LayoutDashboard, group: "Overview" }]);
    const login = admin.find((e) => e.id === "section-login-activity")!;
    expect(scoreEntry(login, "logn act")).toBe(10);
  });

  it("returns 0 for unrelated queries and empty input", () => {
    expect(scoreEntry(dashboard, "zzzzzz")).toBe(0);
    expect(scoreEntry(dashboard, "  ")).toBe(0);
  });
});

describe("searchEntries + groupResults", () => {
  it("sorts best matches first and groups by category in fixed order", () => {
    const entries = buildSearchIndex(items);
    const results = searchEntries(entries, "settings");
    expect(results[0]?.title).toBe("Settings");
    const groups = groupResults(searchEntries(entries, "password"));
    expect(groups.map(([category]) => category)).toEqual(["Settings"]);
    const all = groupResults(searchEntries(entries, "a"));
    const order = all.map(([category]) => category);
    expect(order).toEqual([...order].sort((a, b) => ["Pages", "Sections", "Settings", "Actions"].indexOf(a) - ["Pages", "Sections", "Settings", "Actions"].indexOf(b)));
  });
});

describe("pushRecent", () => {
  it("keeps the 5 most recent, newest first, without duplicates", () => {
    let list: string[] = [];
    for (const id of ["a", "b", "c", "d", "e", "f"]) list = pushRecent(list, id);
    expect(list).toEqual(["f", "e", "d", "c", "b"]);
    expect(pushRecent(list, "c")).toEqual(["c", "f", "e", "d", "b"]);
  });
});
