import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { startActivityReporter } from "@/lib/activity-reporter";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { clearThreads } from "./assistant-threads";
import {
  AUTO_SIGN_OUT_SCOPE,
  sessionCheckStep,
  sessionExpired,
  type SignOutScope,
} from "./security-policy";
import { useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

import type { Role } from "./auth-roles";
export type { Role };
export type UserContext = {
  user_id: string;
  full_name: string | null;
  role: Role;
  org_id: string;
  org_name: string;
  is_internal: boolean;
  mfa_required: boolean;
  aal: "aal1" | "aal2";
  plan?: "free" | "essentials" | "complete" | "monitoring";
  is_test?: boolean;
};

type AuthState = {
  session: Session | null;
  ctx: UserContext | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: (reason?: string) => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  session: null,
  ctx: null,
  loading: true,
  refresh: async () => {},
  signOut: async () => {},
});
export const useAuth = () => useContext(AuthContext);
export const isInternal = (r?: Role | null) => r === "coder" || r === "sales" || r === "admin";

// Two-step sign-in (6-digit code) enforcement. Set to true to require the code again.
export const TWO_STEP_SIGNIN_ENABLED = false;

// Practice owner/member authenticator setup (Settings card + recommendation banner). Set to true to show it again.
export const PRACTICE_MFA_SETUP_ENABLED = false;

// PRD 13.2: internal session idle timeout 15 minutes, client 60 minutes
const IDLE_MS = { internal: 15 * 60_000, client: 60 * 60_000 };
const WARN_MS = 2 * 60_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ctx, setCtx] = useState<UserContext | null>(null);
  const [loading, setLoading] = useState(true);
  const lastActive = useRef(Date.now());
  const startedAt = useRef<number | null>(null);
  const [warn, setWarn] = useState(false);
  const href = useRouterState({ select: (st) => st.location.href });
  // In-app page changes count as activity.
  useEffect(() => {
    lastActive.current = Date.now();
    setWarn(false);
  }, [href]);

  const loadCtx = useCallback(
    async (s: Session | null) => {
      if (!s) {
        setCtx(null);
        startedAt.current = null;
        return;
      }
      let sessionResult = await supabase.rpc("security_active_sessions");
      let errors = 0;
      while (sessionResult.error) {
        const step = sessionCheckStep(errors, { error: true, valid: false });
        errors = step.errors;
        if (step.signOut) break;
        await new Promise((resolve) => setTimeout(resolve, 15_000));
        sessionResult = await supabase.rpc("security_active_sessions");
      }
      const { data: sessions, error: sessionError } = sessionResult;
      const current = (sessions as { current_session: boolean; started_at: string }[] | null)?.find(
        (row) => row.current_session,
      );
      if (sessionError || !current || sessionExpired(Date.parse(current.started_at), Date.now())) {
        await queryClient.cancelQueries();
        queryClient.clear();
        clearThreads();
        await supabase.auth.signOut({ scope: "local" });
        setCtx(null);
        setSession(null);
        return;
      }
      startedAt.current = Date.parse(current.started_at);
      const { data } = await supabase.rpc("my_context");
      setCtx((data as UserContext | null) ?? null);
    },
    [queryClient],
  );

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

  const signOut = useCallback(
    async (reason?: string, scope: SignOutScope = "global") => {
      await queryClient.cancelQueries();
      queryClient.clear();
      clearThreads();
      await supabase.auth.signOut({ scope });
      setCtx(null);
      setSession(null);
      if (reason) sessionStorage.setItem("signout_reason", reason);
    },
    [queryClient],
  );

  // Server idle check: report genuine input only (silent until the database function exists).
  useEffect(() => {
    if (!session) return;
    return startActivityReporter({
      rpc: () => supabase.rpc("security_note_activity" as never),
      onSignInAgain: (m) => void signOut(m, AUTO_SIGN_OUT_SCOPE),
    });
  }, [session, signOut]);

  // idle timeout
  const checkErrors = useRef(0);
  useEffect(() => {
    checkErrors.current = 0;
  }, [session?.user.id]);
  useEffect(() => {
    if (!session) return;
    const bump = () => {
      lastActive.current = Date.now();
    };
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const id = setInterval(() => {
      if (startedAt.current !== null && sessionExpired(startedAt.current, Date.now())) {
        void signOut("Your 12-hour session has ended. Please sign in again.", AUTO_SIGN_OUT_SCOPE);
        return;
      }
      const limit = isInternal(ctx?.role) ? IDLE_MS.internal : IDLE_MS.client;
      const idle = Date.now() - lastActive.current;
      if (idle > limit) {
        setWarn(false);
        void signOut("You were signed out after a period of inactivity.", AUTO_SIGN_OUT_SCOPE);
        return;
      }
      setWarn(idle > limit - WARN_MS);
      if (idle > limit - WARN_MS) return;
      void supabase.rpc("security_session_valid").then(({ data, error }) => {
        const step = sessionCheckStep(checkErrors.current, { error: !!error, valid: !!data });
        checkErrors.current = step.errors;
        if (step.signOut)
          void signOut("This session has ended. Please sign in again.", AUTO_SIGN_OUT_SCOPE);
      });
    }, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(id);
    };
  }, [session, ctx?.role, signOut]);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await loadCtx(data.session);
  }, [loadCtx]);

  const stay = async () => {
    lastActive.current = Date.now();
    setWarn(false);
    await supabase.auth.refreshSession();
  };
  return (
    <AuthContext.Provider value={{ session, ctx, loading, refresh, signOut }}>
      {children}
      <Modal
        open={warn && !!session}
        onClose={() => void stay()}
        title="Still there?"
        stayOpenOnOutside
        footer={
          <>
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
            <Button onClick={() => void stay()}>Stay signed in</Button>
          </>
        }
      >
        <p className="text-sm">You'll be signed out in about 2 minutes because of inactivity.</p>
      </Modal>
    </AuthContext.Provider>
  );
}
