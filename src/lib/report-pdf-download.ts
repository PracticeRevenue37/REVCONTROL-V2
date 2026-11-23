import { supabase } from "./supabase";
import { ensureStepUp } from "./security-client";

export async function downloadServerReport(
  ids: {
    report_id: string;
    run_id: string;
    version: number;
  },
  onSnapshotUnavailable?: () => Promise<void>,
  fallbackFilename = "RevControl Audit.pdf",
) {
  await ensureStepUp();
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Please sign in again.");
  const response = await fetch("/api/public/fn/report-pdf", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify(ids),
  });
  if (!response.ok) {
    const failure: unknown = await response.json().catch(() => null);
    if (
      response.status === 503 &&
      failure &&
      typeof failure === "object" &&
      "code" in failure &&
      failure.code === "PDF_SNAPSHOT_UNAVAILABLE" &&
      onSnapshotUnavailable
    ) {
      await onSnapshotUnavailable();
      return;
    }
    throw new Error("Could not prepare the PDF. Please verify your access and try again.");
  }
  if (!response.headers.get("Content-Type")?.includes("application/pdf"))
    throw new Error("Could not prepare the PDF.");
  const blob = await response.blob();
  if (!blob.size) throw new Error("Could not prepare the PDF.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const encodedName = response.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  let filename = fallbackFilename.replace(/[\\/\r\n]/g, "-");
  try {
    if (encodedName) filename = decodeURIComponent(encodedName).replace(/[\\/\r\n]/g, "-");
  } catch { /* Older servers may not supply a valid filename. */ }
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
