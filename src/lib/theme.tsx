import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "./auth";
import { supabase } from "./supabase";
import {
  defaultAppearance,
  normalizeAppearance,
  resolvedTheme,
  type Appearance,
  type ThemeChoice,
} from "./appearance";

const ThemeContext = createContext<{
  theme: ThemeChoice;
  appearance: Appearance;
  saving: boolean;
  error: string | null;
  setTheme: (theme: ThemeChoice) => void;
  updateAppearance: (v: Partial<Appearance>) => void;
}>({
  theme: "system",
  appearance: defaultAppearance,
  saving: false,
  error: null,
  setTheme: () => {},
  updateAppearance: () => {},
});
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const user = session?.user;
  const key = user ? `ucb-appearance:${user.id}` : "ucb-appearance:public";
  const [appearance, setAppearance] = useState<Appearance>(defaultAppearance);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apply = (v: Appearance) => {
    const root = document.documentElement;
    root.classList.toggle(
      "dark",
      resolvedTheme(v.theme, window.matchMedia("(prefers-color-scheme: dark)").matches) === "dark",
    );
    root.dataset.density = v.density;
    root.dataset.reduceMotion = String(v.reduceMotion);
    root.dataset.theme = v.theme;
  };
  useEffect(() => {
    if (loading) return;
    let next = defaultAppearance;
    try {
      const cached = localStorage.getItem(key);
      next = normalizeAppearance(
        cached
          ? JSON.parse(cached)
          : (user?.user_metadata?.appearance ?? { theme: localStorage.getItem("ucb-theme") }),
      );
      localStorage.setItem("ucb-appearance-key", key);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* private browsing still supports the system theme */
    }
    setAppearance(next);
    apply(next);
  }, [key, loading]);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => apply(appearance);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [appearance]);
  const updateAppearance = (patch: Partial<Appearance>) => {
    const next = normalizeAppearance({ ...appearance, ...patch });
    setAppearance(next);
    apply(next);
    setError(null);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      localStorage.setItem("ucb-appearance-key", key);
    } catch {
      setError("This browser could not save your preference.");
    }
    if (user) {
      setSaving(true);
      void supabase.auth
        .updateUser({ data: { appearance: next } })
        .then((result) => {
          if (result.error) setError("Saved on this device; account sync is unavailable.");
        })
        .catch(() => setError("Saved on this device; account sync is unavailable."))
        .finally(() => setSaving(false));
    }
  };
  return (
    <ThemeContext.Provider
      value={{
        theme: appearance.theme,
        appearance,
        saving,
        error,
        setTheme: (theme) => updateAppearance({ theme }),
        updateAppearance,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
export const useTheme = () => useContext(ThemeContext);
