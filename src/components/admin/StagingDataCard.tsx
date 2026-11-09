import { useState } from "react";
import { toast } from "sonner";
import { invoke } from "@/lib/api";
import { APP_ENV, IS_PRODUCTION } from "@/lib/app-env";
import { Alert, Button, Card, Modal } from "@/components/ui";

/** Staging-only: seed or reset the synthetic test practice. The server refuses in production too. */
export function StagingDataCard() {
  const [confirm, setConfirm] = useState<null | "seed" | "reset">(null);
  const [busy, setBusy] = useState(false);
  if (IS_PRODUCTION) return null;
  const run = async (action: "seed" | "reset") => {
    setBusy(true);
    setConfirm(null);
    try {
      const r = await invoke<{
        users?: { role: string; email: string }[];
        claims?: number;
        removedOrgs?: number;
      }>("staging-data", { action });
      toast.success(
        action === "seed"
          ? `Test practice loaded: ${r.claims} synthetic claims, ${r.users?.length} test users.`
          : `Test data removed (${r.removedOrgs} test organizations).`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete this request.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={`Test data (${APP_ENV})`}>
      <p className="text-sm">
        Loads the fictional “Sunny Dermatology (TEST)” practice with one test user per role
        (staging+&lt;role&gt;@revlens.test). Only available outside production.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button loading={busy} onClick={() => setConfirm("seed")}>
          Seed test data
        </Button>
        <Button variant="secondary" loading={busy} onClick={() => setConfirm("reset")}>
          Reset test data
        </Button>
      </div>
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm === "seed" ? "Seed test data?" : "Reset test data?"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => confirm && run(confirm)}>
              Verify & continue
            </Button>
          </>
        }
      >
        <Alert kind="warning">
          {confirm === "seed"
            ? "Existing test data is removed first, then loaded again."
            : "All seeded test practices and test users are deleted."}
        </Alert>
        <p className="mt-3 text-sm">This action is recorded in the audit log.</p>
      </Modal>
    </Card>
  );
}
