export const SUMMIT_DEMO_ORG = "5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd";

export function canRemoveSummitDemo(
  org: { id: string; is_test?: boolean | null },
  role: string | undefined,
) {
  return role === "admin" && org.is_test === true && org.id === SUMMIT_DEMO_ORG;
}
