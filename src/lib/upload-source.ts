export type UploadSource = { id: string; original_name: string; detected_type: string | null };

/** Prefer X12 only for overlapping records, never discard unrelated coverage. */
export function chooseUploadSource(incoming: UploadSource, existing?: UploadSource): UploadSource {
  if (!existing || existing.id === incoming.id) return incoming;
  const x12 = incoming.detected_type === "835" || incoming.detected_type === "837P";
  const existingX12 = existing.detected_type === "835" || existing.detected_type === "837P";
  return existingX12 && !x12 ? existing : incoming;
}
