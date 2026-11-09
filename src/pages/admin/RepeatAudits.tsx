import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { ensureStepUp } from "@/lib/security-client";
import { Alert, Button, Card, Input, Loadable, Modal, PageHeader } from "@/components/ui";

type Review = {
  id: string;
  run_id: string;
  org_id: string;
  org_name: string;
  status: "pending" | "approved" | "rejected";
  rules: {
    group_npi?: boolean;
    tax_name?: boolean;
    provider_npi?: { matched: number; of: number };
    claim_hash?: { matched: number };
  };
  signals: { email_domain?: string[]; phone?: string[]; ip?: string[] };
  matched: { id: string; name: string }[];
  created_at: string;
  decided_at: string | null;
  reason: string | null;
};

export function ruleLines(r: Review["rules"]): string[] {
  return [
    r.group_npi && "Same group NPI",
    r.tax_name && "Same Tax ID last 4 and practice name",
    r.provider_npi && `${r.provider_npi.matched} of ${r.provider_npi.of} provider NPIs match`,
    r.claim_hash && `${r.claim_hash.matched.toLocaleString("en-US")} claim lines match`,
  ].filter(Boolean) as string[];
}

/** Admin: free audits held as a possible repeat. Approve releases the audit; reject cancels it. Both need an authenticator code and a reason. */
export default function RepeatAudits() {
  const list = useAsync(async () => {
    const { data, error } = await supabase.rpc("admin_repeat_audit_reviews" as never);
    if (error) throw new Error("Could not load reviews.");
    return (data ?? []) as unknown as Review[];
  }, []);
  const [pick, setPick] = useState<{ r: Review; approve: boolean } | null>(null);
  const [reason, setReason] = useState("");
  const decide = async () => {
    if (!pick) return;
    try {
      await ensureStepUp();
      const { error } = await supabase.rpc(
        "admin_decide_repeat_audit" as never,
        { p_review: pick.r.id, p_approve: pick.approve, p_reason: reason } as never,
      );
      if (error) throw new Error(error.message);
      toast.success(pick.approve ? "Audit released." : "Audit rejected; the practice was emailed.");
      setPick(null);
      setReason("");
      list.reload(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  };
  return (
    <div>
      <PageHeader
        title="Repeat free audits"
        subtitle="Free audits held because they match another practice's free audit in the last 12 months."
      />
      <Loadable state={list}>
        {(rows) =>
          rows.length === 0 ? (
            <Alert kind="success">No free audits are waiting for review.</Alert>
          ) : (
            <div className="space-y-4">
              {rows.map((r) => {
                const sig = [
                  r.signals.email_domain?.length &&
                    `Same email domain: ${r.signals.email_domain.join(", ")}`,
                  r.signals.phone?.length && `Same phone: ${r.signals.phone.join(", ")}`,
                  r.signals.ip?.length && `Same sign-up IP: ${r.signals.ip.join(", ")}`,
                ].filter(Boolean);
                return (
                  <Card
                    key={r.id}
                    title={`Possible repeat free audit · ${r.org_name}`}
                    subtitle={`${r.status === "pending" ? "Waiting for review" : r.status === "approved" ? "Approved" : "Rejected"} · held ${new Date(r.created_at).toLocaleString("en-US")}`}
                  >
                    <div className="space-y-2 text-sm">
                      <p>
                        <strong>Matches:</strong> {r.matched.map((m) => m.name).join(", ")}
                      </p>
                      <ul className="list-disc pl-5">
                        {ruleLines(r.rules).map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                      <p>
                        <strong>Signals (never hold on their own):</strong>{" "}
                        {sig.length ? sig.join(" · ") : "none"}
                      </p>
                      {r.reason && (
                        <p>
                          <strong>Decision reason:</strong> {r.reason}
                        </p>
                      )}
                      {r.status === "pending" && (
                        <div className="flex gap-2 pt-1">
                          <Button onClick={() => setPick({ r, approve: true })}>Approve</Button>
                          <Button
                            variant="secondary"
                            onClick={() => setPick({ r, approve: false })}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )
        }
      </Loadable>
      <Modal
        open={!!pick}
        onClose={() => setPick(null)}
        title={pick?.approve ? "Approve this free audit?" : "Reject this free audit?"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPick(null)}>
              Cancel
            </Button>
            <Button onClick={decide} disabled={!reason.trim()}>
              Verify & save
            </Button>
          </>
        }
      >
        <p className="mb-2 text-sm">
          {pick?.approve
            ? "The audit starts right away."
            : "The audit is cancelled and the practice gets a short email offering monthly monitoring. No reason is shared with them."}{" "}
          This is recorded in the activity log.
        </p>
        <Input
          aria-label="Reason"
          placeholder="Reason (required)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}
