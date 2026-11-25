import { describe, expect, it } from "vitest";
import { homeGateState } from "@/routes/_public.index";

describe("Home route initial sign-in gate", () => {
  it("shows the neutral loading state while the sign-in check is still running", () => {
    expect(homeGateState({ loading: true, session: null, ctx: null })).toEqual({ view: "loading" });
    expect(
      homeGateState({
        loading: true,
        session: { access_token: "synthetic" },
        ctx: { role: "admin" },
      }),
    ).toEqual({ view: "loading" });
  });

  it("sends signed-in practice users straight to /app without showing the home page", () => {
    for (const role of ["practice_owner", "practice_member"] as const) {
      expect(
        homeGateState({ loading: false, session: { access_token: "synthetic" }, ctx: { role } }),
      ).toEqual({ view: "redirect", to: "/app" });
    }
  });

  it("sends signed-in staff straight to /admin without showing the home page", () => {
    for (const role of ["admin", "coder", "sales"] as const) {
      expect(
        homeGateState({ loading: false, session: { access_token: "synthetic" }, ctx: { role } }),
      ).toEqual({ view: "redirect", to: "/admin" });
    }
  });

  it("shows the public home page normally for signed-out visitors", () => {
    expect(homeGateState({ loading: false, session: null, ctx: null })).toEqual({ view: "home" });
  });
});