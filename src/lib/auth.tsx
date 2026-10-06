import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { clearThreads } from "./assistant-threads";

export type Role = "practice_owner" | "practice_member" | "coder" | "sales" | "admin";
export type UserContext = {
  user_id: string; full_name: string | null; role: Role; org_id: string; org_name: string;
  is_internal: boolean; mfa_required: boolean; aal: "aal1" | "aal2";
};

type AuthState = {
  session: Session | null;
  ctx: UserContext | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: (reason?: string) => Promise<void>;
};

const AuthContext = createContext<AuthState>({ session: null, ctx: null, loading: true, refresh: async () => {}, signOut: async () => {} });
export const useAuth = () => useContext(AuthContext);
export const isInternal = (r?: Role | null) => r === "coder" || r === "sales" || r === "admin";

// Two-step sign-in (6-digit code) enforcement. Set to true to require the code again.
export const TWO_STEP_SIGNIN_ENABLED = false;

// PRD 13.2: internal session idle timeout 15 minutes, client 60 minutes
const IDLE_MS = { internal: 15 * 60_000, client: 60 * 60_000 };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ctx, setCtx] = useState<UserContext | null>(null);
  const [loading, setLoading] = useState(true);
  const lastActive = useRef(Date.now());

  const loadCtx = useCallback(async (s: Session | null) => {
    if (!s) { setCtx(null); return; }
    const { data } = await supabase.rpc("my_context");
    setCtx((data as UserContext | null) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadCtx(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === "SIGNED_OUT") clearThreads();
      setSession(s);
      setTimeout(() => loadCtx(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadCtx]);

  const signOut = useCallback(async (reason?: string) => {
    clearThreads();
    await supabase.auth.signOut();
    setCtx(null);
    if (reason) sessionStorage.setItem("signout_reason", reason);
  }, []);

  // idle timeout
  useEffect(() => {
    if (!session) return;
    const bump = () => { lastActive.current = Date.now(); };
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const id = setInterval(() => {
      const limit = isInternal(ctx?.role) ? IDLE_MS.internal : IDLE_MS.client;
      if (Date.now() - lastActive.current > limit) signOut("You were signed out after a period of inactivity.");
    }, 30_000);
    return () => { events.forEach((e) => window.removeEventListener(e, bump)); clearInterval(id); };
  }, [session, ctx?.role, signOut]);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await loadCtx(data.session);
  }, [loadCtx]);

  return <AuthContext.Provider value={{ session, ctx, loading, refresh, signOut }}>{children}</AuthContext.Provider>;
}
