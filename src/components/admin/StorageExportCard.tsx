import { useState } from "react";
import { toast } from "sonner";
import { call, invoke } from "@/lib/api";
import { ensureStepUp } from "@/lib/security-client";
import { useAsync } from "@/lib/hooks";
import { Button, Card, Loadable } from "@/components/ui";

type Status = { enabled: boolean; files?: number; bytes?: number };

/** Admin-only: one ZIP of every uploaded file for the backend move. Hidden unless turned on. */
export function StorageExportCard() {
  const status = useAsync(() => invoke<Status>("storage-export", { action: "status" }), []);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await ensureStepUp();
      const res = await call("storage-export", { action: "export" });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Could not export files.");
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: "uploads-export.zip" });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success("File export downloaded.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not export files.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Loadable state={status}>
      {(s) =>
        !s.enabled ? null : (
          <Card title="File export for backend move">
            <p className="text-sm">
              {s.files} uploaded file(s), {((s.bytes ?? 0) / 1048576).toFixed(1)} MB. The ZIP keeps each
              file's folder path and includes a checklist of every file. Only the count is recorded in the
              audit log.
            </p>
            <div className="mt-3">
              <Button loading={busy} onClick={run}>
                Verify & download ZIP
              </Button>
            </div>
          </Card>
        )
      }
    </Loadable>
  );
}
