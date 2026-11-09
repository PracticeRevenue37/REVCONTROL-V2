/** Browser copy suffixes do not make an upload a different report. */
export function activeUpload(file: { status?: string | null; deleted_at?: string | null }) {
  return !file.deleted_at && file.status !== "deleted" && file.status !== "soft_deleted";
}

export function uploadNameKey(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s*\(\d+\)(?=\.[^.]+$)/, "")
    .replace(/[\s_-]+/g, "");
}

export async function uploadContentHash(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function practiceMismatch(
  groupNpi: string | null,
  knownNpis: string[],
  billingNpis: string[],
  providerNpis: string[],
) {
  const known = new Set(knownNpis.filter(Boolean));
  return (
    (Boolean(groupNpi) && billingNpis.some((n) => n && n !== groupNpi)) ||
    (known.size > 0 && providerNpis.some((n) => n && !known.has(n)))
  );
}
