import { supabase } from "./supabase";
import { ensureStepUp } from "./security-client";

export async function downloadServerReport(ids: {
  report_id: string;
  run_id: string;
  version: number;
}) {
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
  if (!response.ok)
    throw new Error(
      "Server PDF is awaiting the reviewed report snapshot setup. Please use Print for now.",
    );
  if (!response.headers.get("Content-Type")?.includes("application/pdf"))
    throw new Error("Could not prepare the PDF.");
  const blob = await response.blob();
  if (!blob.size) throw new Error("Could not prepare the PDF.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "REVCONTROL-report.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
