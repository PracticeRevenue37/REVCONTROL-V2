import { useState } from "react";
import { toast } from "sonner";
import { invoke } from "@/lib/api";
import { ensureStepUp } from "@/lib/security-client";
import { useAsync } from "@/lib/hooks";
import { Alert, Button, Card, Loadable, Modal } from "@/components/ui";

type Status = { current_key_id: string; pending: Record<string, number> };
const LABEL: Record<string, string> = {
  claims: "Claims",
  chart_notes: "Chart notes",
  staff_roster: "Staff roster",
};

/** Admin-only: re-encrypt patient details still on an older key. Shows counts only. */
export function PhiKeyCard() {
  const status = useAsync(() => invoke<Status>("phi-rekey", { action: "status" }), []);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setConfirm(false);
    setBusy(true);
    try {
      await ensureStepUp();
      const r = await invoke<{ result: Record<string, { done: number; failed: number }> }>(
        "phi-rekey",
        { action: "run", limit: 1000 },
      );
      const done = Object.values(r.result).reduce((s, x) => s + x.done, 0);
      const failed = Object.values(r.result).reduce((s, x) => s + x.failed, 0);
      (failed ? toast.error : toast.success)(
        `Re-encrypted ${done} record(s)${failed ? `, ${failed} could not be re-encrypted` : ""}.`,
      );
      status.reload(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete this request.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Encryption key rotation">
      <Loadable state={status}>
        {(s) => {
          const total = Object.values(s.pending).reduce((a, b) => a + b, 0);
          return (
            <>
              <p className="text-sm">
                Current key: <strong>{s.current_key_id}</strong>.{" "}
                {total === 0
                  ? "All patient details use the current key."
                  : `${total} record(s) still use an older key.`}
              </p>
              <ul className="mt-2 text-sm">
                {Object.entries(s.pending).map(([t, n]) => (
                  <li key={t}>
                    {LABEL[t] ?? t}: {n} waiting
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <Button
                  loading={busy}
                  disabled={total === 0}
                  hint="Nothing to re-encrypt"
                  onClick={() => setConfirm(true)}
                >
                  Re-encrypt now
                </Button>
              </div>
            </>
          );
        }}
      </Loadable>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Re-encrypt patient details?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button onClick={run}>Verify & start</Button>
          </>
        }
      >
        <Alert kind="info">
          Up to 1,000 records per table are moved to the current key each run. Run again until
          nothing is waiting.
        </Alert>
        <p className="mt-3 text-sm">Only counts are recorded in the audit log.</p>
      </Modal>
    </Card>
  );
}
