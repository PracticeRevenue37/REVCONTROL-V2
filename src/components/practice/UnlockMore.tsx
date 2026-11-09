import { useState } from "react";
import { Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { invoke } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { usd } from "@/lib/format";
import { PAID_EXTRAS, PAID_FEATURES } from "@/lib/plans";
import { Alert, Button, Card } from "@/components/ui";

type Buckets = Record<string, number>;

/** Latest published Tier 1 report's opportunity areas (already visible to the practice on the free plan). */
function useLatestBuckets(orgId?: string) {
  return useAsync(async () => {
    if (!orgId) return null;
    const { data: runs } = await supabase
      .from("audit_runs")
      .select("id")
      .eq("org_id", orgId)
      .eq("tier", 1)
      .eq("status", "complete")
      .order("created_at", { ascending: false })
      .limit(1);
    if (!runs?.[0]) return null;
    const { data } = await supabase.rpc("report_for_viewer", { p_run: runs[0].id });
    return (
      (
        (data as { payload?: unknown } | null)?.payload as
          { headline?: { buckets?: Buckets } } | undefined
      )?.headline?.buckets ?? null
    );
  }, [orgId]);
}

/** One line per paid feature, using the practice's own report figures where we have them. */
function pitchLines(b: Buckets | null) {
  const n = (k: string) => ((b?.[k] ?? 0) > 0 ? usd(b![k]!) : null);
  const lines: Record<string, string | null> = {
    "/app/appeals":
      n("recoverable_denials_usd") &&
      `${n("recoverable_denials_usd")} in denials you can still appeal: get ready-made appeal letters with Essentials`,
    "/app/recovery":
      n("underpayments_usd") &&
      `${n("underpayments_usd")} in underpayments found: track what payers pay back, with an ROI report`,
    "/app/trends":
      n("aged_ar_at_risk_usd") &&
      `${n("aged_ar_at_risk_usd")} in aged A/R at risk: watch it fall month by month`,
    "/app/claims":
      n("preventable_future_denials_usd") &&
      `${n("preventable_future_denials_usd")} in preventable denials: catch them before you submit`,
  };
  return PAID_FEATURES.map((f) => ({ ...f, text: lines[f.path] ?? f.pitch }));
}

export function UnlockMore({ compact = false }: { compact?: boolean }) {
  const { ctx } = useAuth();
  const buckets = useLatestBuckets(ctx?.org_id);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const talk = async () => {
    setState("sending");
    try {
      await invoke("plan-interest", {});
      setState("sent");
    } catch {
      setState("error");
    }
  };
  const items = pitchLines(buckets.data ?? null);
  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles size={16} aria-hidden /> Unlock with Essentials / Complete
        </span>
      }
      subtitle="Your Free Audit includes the Tier 1 audit. Essentials and Complete add these tools; your data is always kept."
    >
      <ul className="space-y-2 text-sm">
        {(compact ? items.slice(0, 4) : items).map((f) => (
          <li key={f.path}>
            <strong>{f.label}</strong> ({f.plan === "essentials" ? "Essentials" : "Complete"}):{" "}
            {f.text}
          </li>
        ))}
        {!compact &&
          PAID_EXTRAS.map((x) => (
            <li key={x}>
              <strong>{x}</strong>
            </li>
          ))}
      </ul>
      <div className="mt-4">
        {state === "sent" ? (
          <Alert kind="success">
            Thanks — our team will contact you shortly about Essentials and Complete.
          </Alert>
        ) : (
          <>
            {state === "error" && (
              <div className="mb-2">
                <Alert kind="error">
                  We couldn't send that. Please try again or use Help & support.
                </Alert>
              </div>
            )}
            <Button onClick={talk} disabled={state === "sending"}>
              {state === "sending" ? "Sending…" : "Talk to us"}
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
