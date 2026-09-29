import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type StepKey = "profile" | "locations" | "providers" | "payers" | "baa" | "questionnaire";
export type OnboardingStatus = Record<StepKey, boolean>;

export const STEP_KEYS: StepKey[] = ["profile", "locations", "providers", "payers", "baa", "questionnaire"];

export function friendlyDbError(err: { message?: string; code?: string } | null | undefined): string {
  if (!err) return "Something went wrong. Please try again.";
  const m = (err.message ?? "").toLowerCase();
  const code = err.code ?? "";
  if (code === "23505" || m.includes("duplicate key")) return "This entry already exists.";
  if (code === "23503" || m.includes("foreign key"))
    return "This item is linked to other information, so it can't be changed or removed right now.";
  if (code === "23514" || m.includes("check constraint")) return "One of the values isn't allowed. Please check your entries.";
  if (code === "23502" || m.includes("null value")) return "Please fill in all required fields.";
  if (code === "42501" || m.includes("permission denied") || m.includes("row-level security"))
    return "You don't have permission to make this change. Only the practice owner can edit this.";
  if (code === "PGRST202" || m.includes("could not find the function"))
    return "This feature isn't available yet on the server. Please contact support.";
  if (m.includes("jwt") || m.includes("not authenticated")) return "Your session has expired. Please log in again.";
  if (m.includes("fetch") || m.includes("network")) return "We couldn't reach the server. Check your connection and try again.";
  return err.message || "Something went wrong. Please try again.";
}

export function normalizeStatus(data: unknown): OnboardingStatus {
  const raw = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  const out = {} as OnboardingStatus;
  for (const k of STEP_KEYS) out[k] = Boolean(raw?.[k]);
  return out;
}

export async function fetchStatus() {
  const { data, error } = await supabase.rpc("onboarding_status");
  if (error) return { error: friendlyDbError(error) } as const;
  return { status: normalizeStatus(data) } as const;
}

// Questionnaire is a later step (after upload); not required for onboarding.
export const REQUIRED_KEYS: StepKey[] = ["profile", "locations", "providers", "payers", "baa"];

export function isComplete(s: OnboardingStatus) {
  return REQUIRED_KEYS.every((k) => s[k]);
}

export type OrgContext =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; orgId: string; userId: string; role: string; canEdit: boolean };

export function useOrgContext(): OrgContext {
  const [ctx, setCtx] = useState<OrgContext>({ state: "loading" });
  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return setCtx({ state: "error", message: "Please log in again." });
      const [org, prof] = await Promise.all([
        supabase.rpc("my_org_id"),
        supabase.from("profiles").select("role").eq("id", u.user.id).maybeSingle(),
      ]);
      if (org.error) return setCtx({ state: "error", message: friendlyDbError(org.error) });
      if (prof.error) return setCtx({ state: "error", message: friendlyDbError(prof.error) });
      if (!org.data) return setCtx({ state: "error", message: "Your account isn't linked to a practice yet." });
      const role = (prof.data?.role as string) ?? "practice_member";
      setCtx({ state: "ready", orgId: String(org.data), userId: u.user.id, role, canEdit: role === "practice_owner" });
    })();
  }, []);
  return ctx;
}

export const digits = (v: string, n: number) => new RegExp(`^\\d{${n}}$`).test(v);
