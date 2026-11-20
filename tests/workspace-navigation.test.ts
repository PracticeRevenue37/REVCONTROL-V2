import { describe, expect, it } from "vitest";
import { sidebarExpanded, sidebarStorageKey, workspaceShortcuts } from "../src/components/layout/workspace-navigation";

describe("portal sidebar preferences", () => {
  it("defaults to collapsed and restores only an explicit expanded preference", () => {
    expect(sidebarExpanded(null)).toBe(false);
    expect(sidebarExpanded("collapsed")).toBe(false);
    expect(sidebarExpanded("expanded")).toBe(true);
    expect(sidebarExpanded("invalid")).toBe(false);
  });
  it("keeps each user's preference separate", () => {
    expect(sidebarStorageKey("user-a")).not.toBe(sidebarStorageKey("user-b"));
  });
  it("orders practice shortcuts as requested", () => {
    const items = ["/app/support", "/app/settings", "/app/audits", "/app/upload"].map(to => ({ to }));
    expect(workspaceShortcuts("practice", items).map(i => i.to)).toEqual(["/app/upload", "/app/audits", "/app/support"]);
  });
  it("staff shortcuts never add destinations missing from the authorized menu", () => {
    const items = ["/admin/qa", "/admin/appeals"].map(to => ({ to }));
    expect(workspaceShortcuts("staff", items)).toEqual([{ to: "/admin/qa" }]);
    expect(workspaceShortcuts("staff", [{ to: "/admin/orgs" }])).toEqual([{ to: "/admin/orgs" }]);
  });
});