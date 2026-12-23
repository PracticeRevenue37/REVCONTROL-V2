import { useEffect, useState } from "react";
import { useSearchParams } from "@/lib/router-compat";
import { invoke, rpc } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { ensureStepUp } from "@/lib/security-client";
import { Alert, Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { isBlockingSubscriptionStatus } from "@/lib/billing";

type Status = {
  plan_code: string | null;
  plan_name: string | null;
  status: string;
  period_start: string | null;
  period_end: string | null;
  cancel_at_period_end: boolean;
  grace_ends_at: string | null;
  claims_used: number;
  claim_limit: number | null;
  claims_level: "none" | "ok" | "warn80" | "limit";
  users_active: number;
  user_limit: number | null;
  users_level: "none" | "ok" | "warn80" | "limit";
  billing_email: string | null;
  has_customer: boolean;
  usage_counted: boolean;
};
type Plan = {
  code: string;
  name: string;
  price_cents: number | null;
  claim_limit: number | null;
  user_limit: number | null;
  checkout_enabled: boolean;
  contact_sales: boolean;
};

const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US") : "—");
const usageLine = (used: number, limit: number | null, level: string) =>
  limit === null
    ? `${used}`
    : `${used} of ${limit} (${level === "limit" ? "limit reached" : level === "warn80" ? "over 80%" : "within limit"})`;

export default function BillingPage() {
  const { ctx } = useAuth();
  const [params] = useSearchParams();
  const isOwner = ctx?.role === "practice_owner";
  const [status, setStatus] = useState<Status | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const load = async () => {
    const [s, p] = await Promise.all([
      invoke<{ billing: Status }>("billing", { action: "status" }).catch(() => null),
      rpc<Plan[] | null>("billing_plans_public").catch(() => null),
    ]);
    setStatus(s?.billing ?? null);
    setPlans(Array.isArray(p) ? p : []);
    const signedIn = (await supabase.auth.getUser()).data.user?.email ?? "";
    setEmail(s?.billing?.billing_email ?? signedIn);
  };
  useEffect(() => {
    load();
  }, []);

  const redirect = async (action: "checkout" | "portal", planCode?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await ensureStepUp();
      const { url } = await invoke<{ url: string }>("billing", {
        action,
        ...(planCode ? { plan_code: planCode } : {}),
      });
      window.location.href = url;
    } catch (e) {
      setMsg({
        kind: "error",
        text: e instanceof Error ? e.message : "Could not open billing. Please try again.",
      });
      setBusy(false);
    }
  };

  const saveEmail = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await invoke("billing", { action: "set_email", email });
      setMsg({ kind: "success", text: "Billing email saved." });
      await load();
    } catch (e) {
      setMsg({
        kind: "error",
        text: e instanceof Error ? e.message : "Could not save the billing email.",
      });
    } finally {
      setBusy(false);
    }
  };

  const active = status && ["active", "trialing", "past_due"].includes(status.status);
  // A subscription that exists in any blocking status: plans change in the portal, not through a second checkout.
  const blocked = !!status && isBlockingSubscriptionStatus(status.status);
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <PageHeader
        title="Billing"
        subtitle="Your plan, usage for this billing period and payment details."
      />
      {params.get("checkout") === "success" && (
        <Alert kind="success">
          Thanks. Your subscription is being confirmed; this page updates in a moment.
        </Alert>
      )}
      {params.get("checkout") === "cancel" && (
        <Alert kind="info">Checkout was cancelled. You have not been charged.</Alert>
      )}
      {msg && <Alert kind={msg.kind === "error" ? "error" : "success"}>{msg.text}</Alert>}
      {status?.status === "past_due" && (
        <Alert kind="warning" title="Payment failed">
          Please update your card by {day(status.grace_ends_at)}. After that the practice moves to
          the free plan.
        </Alert>
      )}
      {status?.cancel_at_period_end && (
        <Alert kind="info">
          Your subscription ends on {day(status.period_end)} and then the practice moves to the free
          plan.
        </Alert>
      )}

      <Card title="Current plan">
        <p className="text-sm">
          {active && status ? (
            <>
              <strong>{status.plan_name}</strong> · status {status.status} · period{" "}
              {day(status.period_start)} to {day(status.period_end)}
            </>
          ) : (
            "Free audit. No subscription is active."
          )}
        </p>
        {status?.status === "unpaid" && (
          <p className="mt-3 text-sm text-amber-800">
            There is an unpaid invoice. Pay the open invoice in Manage billing before you subscribe
            again.
          </p>
        )}
        {isOwner && blocked && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy} onClick={() => redirect("portal")}>
              Manage billing
            </Button>
            <Button variant="secondary" loading={busy} onClick={() => redirect("portal")}>
              Change plan
            </Button>
          </div>
        )}
      </Card>

      <Card title="Usage this billing period">
        {status ? (
          <ul className="space-y-2 text-sm">
            <li>
              Audited claims:{" "}
              <strong>
                {usageLine(status.claims_used, status.claim_limit, status.claims_level)}
              </strong>
              {!status.usage_counted && " (test organization, not counted)"}
            </li>
            <li>
              Users:{" "}
              <strong>
                {usageLine(status.users_active, status.user_limit, status.users_level)}
              </strong>
            </li>
          </ul>
        ) : (
          <p className="text-sm text-slate-600">Usage is not available right now.</p>
        )}
        {status && (status.claims_level === "warn80" || status.claims_level === "limit") && (
          <div className="mt-3">
            <Alert kind="warning">
              {status.claims_level === "limit"
                ? "You have reached this plan's claim limit. Audits still run; talk to us about a larger plan."
                : "You are above 80% of this plan's claim limit."}
            </Alert>
          </div>
        )}
        {status && (status.users_level === "warn80" || status.users_level === "limit") && (
          <div className="mt-3">
            <Alert kind="warning">
              Your practice is at or near its user limit for this plan. Adding users is not blocked.
            </Alert>
          </div>
        )}
      </Card>

      <Card title="Choose a plan">
        {!isOwner ? (
          <p className="text-sm text-slate-600">
            Only the practice owner can start or change a subscription.
          </p>
        ) : plans.length === 0 ? (
          <p className="text-sm text-slate-600">Plans are not available right now.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <div key={p.code} className="rounded-lg border border-slate-200 p-4">
                <div className="font-semibold">{p.name}</div>
                <div className="mt-1 text-sm">
                  {p.contact_sales || p.price_cents === null
                    ? "Custom"
                    : `${money(p.price_cents)} / month`}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  {p.claim_limit !== null &&
                    `${p.claim_limit.toLocaleString("en-US")} claims / month`}
                  {p.user_limit !== null && ` · ${p.user_limit} users`}
                </div>
                <div className="mt-3">
                  {p.contact_sales ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        (window.location.href = `mailto:${SUPPORT_EMAIL}?subject=REVCONTROL%20Enterprise%20plan`)
                      }
                    >
                      Contact sales
                    </Button>
                  ) : p.checkout_enabled && blocked ? (
                    <span className="text-xs text-slate-600">
                      Your practice already has a subscription. Use Manage billing above.
                    </span>
                  ) : p.checkout_enabled ? (
                    <Button loading={busy} onClick={() => redirect("checkout", p.code)}>
                      Subscribe
                    </Button>
                  ) : (
                    <Button variant="secondary" disabled>
                      Coming soon
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Billing email">
        <Field
          label="Billing email"
          hint="Receipts and payment notices go here. Defaults to your sign-in email."
        >
          <Input
            type="email"
            value={email}
            maxLength={254}
            onChange={(e) => setEmail(e.target.value)}
            disabled={!isOwner}
          />
        </Field>
        {isOwner && (
          <div className="mt-3">
            <Button variant="secondary" loading={busy} onClick={saveEmail}>
              Save billing email
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
