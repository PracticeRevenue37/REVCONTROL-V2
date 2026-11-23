import { expect, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { workspaceShortcuts } from "@/components/layout/workspace-navigation";

const state = vi.hoisted(() => ({ enabled: false, items: [] as { to: string }[] }));
vi.mock("@/lib/enterprise", () => ({ get ENTERPRISE_AVAILABLE() { return state.enabled; } }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ctx: { role: "admin" } }) }));
vi.mock("@/lib/router-compat", () => ({ Outlet: () => null }));
vi.mock("@/lib/tracking", () => ({ dropTagsForPrivateArea: () => {} }));
vi.mock("@/components/tour/TourProvider", () => ({ TourProvider: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/layout/DashboardWorkspace", () => ({ DashboardWorkspace: ({ items }: { items: { to: string }[] }) => { state.items = items; return null; } }));
import { AdminLayout } from "@/components/layout/AdminLayout";

it("omits disabled enterprise from admin navigation and derived shortcuts", () => {
  state.enabled = false;
  renderToString(createElement(AdminLayout));
  expect(state.items.map(item => item.to)).not.toContain("/admin/enterprise");
  expect(state.items.map(item => item.to)).toContain("/admin/orgs");
  expect(workspaceShortcuts("staff", state.items).map(item => item.to)).not.toContain("/admin/enterprise");
});
it("retains enterprise navigation when availability is explicitly restored", () => {
  state.enabled = true;
  renderToString(createElement(AdminLayout));
  expect(state.items.map(item => item.to)).toContain("/admin/enterprise");
});