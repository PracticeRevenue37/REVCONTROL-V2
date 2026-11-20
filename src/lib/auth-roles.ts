export type Role = "practice_owner" | "practice_member" | "coder" | "sales" | "admin";

export function canUseAppeals(role: string | null | undefined) {
  return role === "coder" || role === "admin";
}

export const CODER_WORK_PATHS = ["/admin/qa", "/admin/appeals", "/admin/claims"] as const;

export function coderCanOpenStaffPath(pathname: string) {
  const path = pathname.replace(/\/+$/, "");
  return path === "/admin/account" || CODER_WORK_PATHS.some(
    (work) => path === work || path.startsWith(`${work}/`),
  );
}
