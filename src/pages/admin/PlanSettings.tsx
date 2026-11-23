import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { ensureStepUp } from "@/lib/security-client";
import { PLAN_LABEL, type Plan } from "@/lib/plans";
import { Alert, Button, Card, Checkbox, Field, Input, PageHeader, Textarea } from "@/components/ui";

type Setting = { plan: Plan; price_label: string; limits: Record<string, number | null> };
type Feature = { feature_key: string; label: string; in_essentials: boolean; in_complete: boolean };
const LIMITS: [string, string][] = [
  ["users", "Users"],
  ["appeal_letters_month", "Appeal letters / month"],
  ["scrub_claims_month", "Scrubber claims / month"],
  ["tier2_charts_quarter", "Tier 2 charts / quarter"],
  ["chat_per_day", "Audit Guide messages / day"],
];
const PLANS: Plan[] = ["free", "essentials", "complete"];

export default function PlanSettings() {
  const [s, setS] = useState<Setting[]>([]);
  const [f, setF] = useState<Feature[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      setLoading(true);
      setLoadError(null);
      const [sr, fr] = await Promise.all([
        supabase.from("plan_settings").select("plan,price_label,limits"),
        supabase
          .from("plan_features")
          .select("feature_key,label,in_essentials,in_complete")
          .order("label"),
      ]);
      if (sr.error || fr.error) {
        setLoadError("Could not load plan settings. Please refresh and try again.");
      } else {
        setS((sr.data ?? []) as Setting[]);
        setF((fr.data ?? []) as Feature[]);
      }
      setLoading(false);
    })();
  }, []);
  const row = (p: Plan) => s.find((x) => x.plan === p);
  const upd = (p: Plan, ch: Partial<Setting>) =>
    setS((all) => all.map((x) => (x.plan === p ? { ...x, ...ch } : x)));
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await ensureStepUp();
      await rpc("admin_save_plan_settings", { p_settings: s, p_features: f, p_reason: reason });
      setMsg({ kind: "success", text: "Saved and logged." });
      setReason("");
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans & limits"
        subtitle="Prices show on the public pricing page. Blank limit = unlimited. Stripe is off; set each practice's plan on its admin page."
      />
      {loadError && <Alert kind="error">{loadError}</Alert>}
      <Card title="Prices and limits">
        {loading ? (
          <p className="text-sm text-slate-600">Loading plans and limits…</p>
        ) : s.length === 0 ? (
          <p className="text-sm text-slate-600">No plan settings found.</p>
        ) : null}
        <div className="grid gap-6 md:grid-cols-3">
          {PLANS.map((p) => {
            const r = row(p);
            if (!r) return null;
            return (
              <div key={p} className="space-y-3">
                <h3 className="font-semibold">{PLAN_LABEL[p]}</h3>
                <Field label="Price shown">
                  <Input
                    value={r.price_label}
                    disabled={p === "free"}
                    maxLength={40}
                    onChange={(e) => upd(p, { price_label: e.target.value })}
                  />
                </Field>
                {LIMITS.map(([k, l]) => (
                  <Field key={k} label={l}>
                    <Input
                      type="number"
                      min={0}
                      value={r.limits[k] ?? ""}
                      onChange={(e) =>
                        upd(p, {
                          limits: {
                            ...r.limits,
                            [k]:
                              e.target.value === ""
                                ? null
                                : Math.max(0, Math.floor(Number(e.target.value))),
                          },
                        })
                      }
                    />
                  </Field>
                ))}
              </div>
            );
          })}
        </div>
      </Card>
      <Card
        title="Which plan includes each feature"
        subtitle="Free never includes these. Checked by the server on every request."
      >
        <ul className="space-y-2">
          {f.map((x) => (
            <li key={x.feature_key} className="flex flex-wrap items-center gap-4">
              <span className="min-w-56">{x.label}</span>
              <Checkbox
                label="Essentials"
                checked={x.in_essentials}
                onChange={(e) =>
                  setF((all) =>
                    all.map((y) =>
                      y.feature_key === x.feature_key
                        ? { ...y, in_essentials: e.target.checked }
                        : y,
                    ),
                  )
                }
              />
              <Checkbox
                label="Complete"
                checked={x.in_complete}
                onChange={(e) =>
                  setF((all) =>
                    all.map((y) =>
                      y.feature_key === x.feature_key ? { ...y, in_complete: e.target.checked } : y,
                    ),
                  )
                }
              />
            </li>
          ))}
        </ul>
      </Card>
      <Field label="Reason for change" required>
        <Textarea
          rows={2}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Button
        onClick={save}
        loading={busy}
        disabled={reason.trim().length < 3}
        hint="Enter a reason first"
      >
        Verify & save
      </Button>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </div>
  );
}
