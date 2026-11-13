import { ENGINE_LABEL } from "@/lib/format";

/** Screen-only label for a failed run where other checks finished; never changes run status. */
export function partialLabel(
  status: string | undefined,
  jobs: { engine: string; status: string }[],
): string | null {
  if (status !== "failed") return null;
  const failed = jobs.filter((j) => j.status === "failed");
  const done = jobs.filter((j) => j.status === "done").length;
  if (!failed.length || !done) return null;
  const names = failed.map((j) => ENGINE_LABEL[j.engine] ?? j.engine).join(", ");
  return `Partial: ${done} of ${jobs.length} checks finished; ${names} failed`;
}
