import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { Alert, Button, Checkbox, Field, Input, Textarea } from "@/components/ui";

// Billing catalogue editor (staff admin only). Reads the table under the staff RLS policy and saves through
// admin_save_billing_plans, which requires a fresh step-up, the admin role and a reason.
type Row = {
  code: string;
  name: string;
  description: string;
  price_cents: number | null;
  claim_limit: number | null;
  user_limit: number | null;
  features: string[];
  stripe_price_id: string | null;
  stripe_lookup_key: string | null;
  checkout_enabled: boolean;
  contact_sales: boolean;
  active: boolean;
  sort_order: number;
};
type Draft = Omit<
  Row,
  | "price_cents"
  | "claim_limit"
  | "user_limit"
  | "features"
  | "stripe_price_id"
  | "stripe_lookup_key"
> & {
  stripe_price_id: string;
  stripe_lookup_key: string;
  price_dollars: string;
  claim_limit: string;
  user_limit: string;
  features_text: string;
};

const toDraft = (r: Row): Draft => ({
  ...r,
  description: r.description ?? "",
  stripe_price_id: r.stripe_price_id ?? "",
  stripe_lookup_key: r.stripe_lookup_key ?? "",
  price_dollars: r.price_cents === null ? "" : (r.price_cents / 100).toFixed(2),
  claim_limit: r.claim_limit === null ? "" : String(r.claim_limit),
  user_limit: r.user_limit === null ? "" : String(r.user_limit),
  features_text: (r.features ?? []).join("\n"),
});

const fromDraft = (d: Draft) => {
  const dollars = d.price_dollars.trim();
  const price = dollars === "" ? null : Math.round(Number(dollars) * 100);
  return {
    code: d.code,
    name: d.name.trim(),
    description: d.description.trim(),
    price_cents: price,
    claim_limit: d.claim_limit.trim() === "" ? null : Number(d.claim_limit),
    user_limit: d.user_limit.trim() === "" ? null : Number(d.user_limit),
    features: d.features_text
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean),
    stripe_price_id: d.stripe_price_id.trim() || null,
    stripe_lookup_key: d.stripe_lookup_key.trim() || null,
    checkout_enabled: d.checkout_enabled,
    contact_sales: d.contact_sales,
    active: d.active,
    sort_order: d.sort_order,
  };
};

type Table = {
  from(t: string): {
    select(c: string): {
      order(c: string, o: { ascending: boolean }): PromiseLike<{ data: unknown; error: unknown }>;
    };
  };
};

export default function BillingPlansEditor() {
  const [rows, setRows] = useState<Draft[]>([]);
  const [reason, setReason] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await (supabase as unknown as Table)
      .from("billing_plans")
      .select("*")
      .order("sort_order", { ascending: true });
    if (res.error) {
      setLoadError("Could not load billing plans. Please refresh.");
      return;
    }
    setRows(((res.data ?? []) as Row[]).map(toDraft));
  };
  useEffect(() => {
    load();
  }, []);

  const set = (i: number, patch: Partial<Draft>) =>
    setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await rpc("admin_save_billing_plans", {
        p_plans: rows.map(fromDraft),
        p_reason: reason.trim(),
      });
      setMsg({ kind: "success", text: "Billing plans saved." });
      await load();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Could not save the plans." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Alert kind="info" title="Test mode">
        Prices and Stripe identifiers here are used for checkout. Create the matching prices in the
        Stripe dashboard first, then paste the price id or lookup key. Enterprise stays "Contact
        sales" with no checkout.
      </Alert>
      {loadError && <Alert kind="error">{loadError}</Alert>}
      {msg && <Alert kind={msg.kind === "error" ? "error" : "success"}>{msg.text}</Alert>}
      {rows.map((r, i) => (
        <section
          key={r.code}
          className="space-y-3 rounded-lg border border-slate-200 p-4"
          aria-label={`${r.name} plan`}
        >
          <h3 className="text-base font-semibold">{r.code}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input
                value={r.name}
                maxLength={60}
                onChange={(e) => set(i, { name: e.target.value })}
              />
            </Field>
            <Field label="Price per month (USD)" hint="Blank = no price shown">
              <Input
                inputMode="decimal"
                value={r.price_dollars}
                onChange={(e) => set(i, { price_dollars: e.target.value })}
              />
            </Field>
            <Field label="Claims per month" hint="Blank = no limit">
              <Input
                inputMode="numeric"
                value={r.claim_limit}
                onChange={(e) => set(i, { claim_limit: e.target.value })}
              />
            </Field>
            <Field label="Users" hint="Blank = no limit">
              <Input
                inputMode="numeric"
                value={r.user_limit}
                onChange={(e) => set(i, { user_limit: e.target.value })}
              />
            </Field>
            <Field label="Stripe price id">
              <Input
                value={r.stripe_price_id}
                maxLength={120}
                onChange={(e) => set(i, { stripe_price_id: e.target.value })}
              />
            </Field>
            <Field label="Stripe lookup key">
              <Input
                value={r.stripe_lookup_key}
                maxLength={64}
                onChange={(e) => set(i, { stripe_lookup_key: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Description">
            <Input
              value={r.description}
              maxLength={300}
              onChange={(e) => set(i, { description: e.target.value })}
            />
          </Field>
          <Field label="Feature bullets (one per line)">
            <Textarea
              rows={3}
              value={r.features_text}
              onChange={(e) => set(i, { features_text: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap gap-4">
            <Checkbox
              label="Checkout enabled"
              checked={r.checkout_enabled}
              onChange={(e) => set(i, { checkout_enabled: e.target.checked })}
            />
            <Checkbox
              label="Contact sales only"
              checked={r.contact_sales}
              onChange={(e) => set(i, { contact_sales: e.target.checked })}
            />
            <Checkbox
              label="Shown on pricing"
              checked={r.active}
              onChange={(e) => set(i, { active: e.target.checked })}
            />
          </div>
        </section>
      ))}
      <Field
        label="Reason for this change"
        required
        hint="Recorded in the audit log (3 to 300 characters)"
      >
        <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Button
        loading={busy}
        disabled={reason.trim().length < 3 || rows.length === 0}
        onClick={save}
      >
        Save billing plans
      </Button>
    </div>
  );
}
