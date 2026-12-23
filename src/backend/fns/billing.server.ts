// Stripe billing service: Checkout and Customer Portal for practice owners (fresh step-up), billing status and email,
// and the hourly reconcile job. Stripe receives only org name, billing email, plan code and org id (src/lib/billing.ts).
import { authenticatedSecurity } from "./_shared/security.server";
import type Stripe from "stripe";
import { loadStripe, loose, type LooseResult } from "./_shared/stripe.server";
import { APP_BASE_URL } from "@/lib/app-env";
import {
  checkoutFields,
  isBlockingSubscriptionStatus,
  isOrgId,
  isPlanCode,
  portalFields,
  stripeCustomerFields,
} from "@/lib/billing";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type PlanRow = {
  code: string;
  name: string;
  price_cents: number | null;
  stripe_price_id: string | null;
  stripe_lookup_key: string | null;
  checkout_enabled: boolean;
  contact_sales: boolean;
};

function returnBase(): string | null {
  const base = (APP_BASE_URL ?? "").replace(/\/$/, "");
  return /^https:\/\/[^\s/]+$/.test(base) ? base : null;
}

/** Audit row for billing actions. Fixed action names; no payloads, no card data. */
async function audit(actor: string | null, org: string, action: string) {
  await loose()
    .from("audit_log")
    .insert({ actor_id: actor, org_id: org, action, entity: "org_subscriptions", entity_id: org })
    .then(
      () => undefined,
      () => undefined,
    );
}

async function orgRow(orgId: string): Promise<{ id: string; name: string } | null> {
  const r = (await loose()
    .from("organizations")
    .select("id,name")
    .eq("id", orgId)
    .maybeSingle()) as LooseResult;
  return (r.data as { id: string; name: string } | null) ?? null;
}

async function customerRow(
  orgId: string,
): Promise<{ stripe_customer_id: string | null; billing_email: string | null } | null> {
  const r = (await loose()
    .from("billing_customers")
    .select("stripe_customer_id,billing_email")
    .eq("org_id", orgId)
    .maybeSingle()) as LooseResult;
  return (
    (r.data as { stripe_customer_id: string | null; billing_email: string | null } | null) ?? null
  );
}

export const SUBSCRIPTION_EXISTS_MESSAGE =
  "This practice already has a subscription. Use Manage billing to change plans.";
export const UNPAID_MESSAGE =
  "This practice has an unpaid invoice. Pay the open invoice in Manage billing before you subscribe.";

/**
 * One subscription per organization. Checks the stored row and the customer's live Stripe subscriptions (the webhook
 * may not have written the row yet). A failed read is "unknown", which refuses checkout rather than allowing a duplicate.
 */
async function subscriptionState(
  orgId: string,
  stripe: Stripe,
): Promise<"blocked" | "unpaid" | "free" | "unknown"> {
  try {
    const row = (await loose()
      .from("org_subscriptions")
      .select("status")
      .eq("org_id", orgId)
      .maybeSingle()) as LooseResult;
    if (row.error) return "unknown";
    const stored = (row.data as { status?: string } | null)?.status;
    if (isBlockingSubscriptionStatus(stored) && stored !== "unpaid") return "blocked";
    const cust = await customerRow(orgId);
    let statuses: string[] = stored ? [stored] : [];
    if (cust?.stripe_customer_id) {
      const list = await stripe.subscriptions.list({
        customer: cust.stripe_customer_id,
        status: "all",
        limit: 100,
      });
      statuses = [...statuses, ...list.data.map((sub) => sub.status)];
    }
    if (statuses.some((s) => isBlockingSubscriptionStatus(s) && s !== "unpaid")) return "blocked";
    if (statuses.includes("unpaid")) return "unpaid";
    return "free";
  } catch {
    return "unknown";
  }
}

async function planRow(code: string): Promise<PlanRow | null> {
  const r = (await loose()
    .from("billing_plans")
    .select(
      "code,name,price_cents,stripe_price_id,stripe_lookup_key,checkout_enabled,contact_sales",
    )
    .eq("code", code)
    .eq("active", true)
    .maybeSingle()) as LooseResult;
  return (r.data as PlanRow | null) ?? null;
}

async function priceIdFor(plan: PlanRow, stripe: Stripe): Promise<string | null> {
  if (plan.stripe_price_id) return plan.stripe_price_id;
  if (!plan.stripe_lookup_key) return null;
  const list = await stripe.prices.list({ lookup_keys: [plan.stripe_lookup_key], limit: 1 });
  return list.data[0]?.id ?? null;
}

/** Entry point for the "billing" service. Browser actions need a verified session; "daily" needs the service key. */
export async function handleBilling(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    org_id?: unknown;
    email?: unknown;
    plan_code?: unknown;
  } | null;
  if (body?.action === "daily") return dailyJob(request);

  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  const role = auth.ctx.role ?? "";
  const ownOrg = auth.ctx.org_id ?? "";
  const isAdmin = role === "admin";
  const orgId = isAdmin && isOrgId(body?.org_id) ? body.org_id : ownOrg;
  if (!isOrgId(orgId) || (!isAdmin && orgId !== ownOrg))
    return reply({ error: "Access removed" }, 403);
  const isOwner = role === "practice_owner";
  const actor = auth.user.id;

  switch (body?.action) {
    case "status": {
      if (!isOwner && !isAdmin) return reply({ error: "Access removed" }, 403);
      const r = (await auth.db.rpc(
        "billing_status" as never,
        { p_org: orgId } as never,
      )) as unknown as LooseResult;
      if (r.error) return reply({ error: "Could not load billing." }, 403);
      return reply({ billing: r.data });
    }
    case "set_email": {
      if (!isOwner && !isAdmin) return reply({ error: "Access removed" }, 403);
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!EMAIL.test(email) || email.length > 254)
        return reply({ error: "Enter a valid billing email." }, 400);
      const r = (await auth.db.rpc(
        "billing_set_email" as never,
        { p_org: orgId, p_email: email } as never,
      )) as unknown as LooseResult;
      if (r.error) return reply({ error: "Could not save the billing email." }, 400);
      return reply({ ok: true });
    }
    case "checkout": {
      if (!isOwner)
        return reply({ error: "Only the practice owner can start a subscription." }, 403);
      if ((await auth.db.rpc("security_require_step_up")).error)
        return reply({ error: "Please verify your identity again." }, 403);
      const code = typeof body?.plan_code === "string" ? body.plan_code : "";
      if (!isPlanCode(code)) return reply({ error: "Choose a plan." }, 400);
      const plan = await planRow(code);
      if (!plan || !plan.checkout_enabled || plan.contact_sales || plan.price_cents === null)
        return reply({ error: "This plan is not available for checkout." }, 400);
      const base = returnBase();
      if (!base) return reply({ error: "Billing is not configured for this site." }, 503);
      const stripeLoad = await loadStripe();
      if (!stripeLoad.ok)
        return reply({ error: "Billing is not available right now.", code: stripeLoad.code }, 503);
      const { stripe } = stripeLoad;
      const state = await subscriptionState(orgId, stripe);
      if (state === "blocked") return reply({ error: SUBSCRIPTION_EXISTS_MESSAGE }, 409);
      if (state === "unpaid") return reply({ error: UNPAID_MESSAGE }, 409);
      if (state === "unknown")
        return reply({ error: "Could not check your subscription. Please try again." }, 503);
      const priceId = await priceIdFor(plan, stripe);
      if (!priceId) return reply({ error: "This plan is not available for checkout." }, 503);
      const org = await orgRow(orgId);
      if (!org) return reply({ error: "Access removed" }, 403);
      const cust = await customerRow(orgId);
      let customerId = cust?.stripe_customer_id ?? null;
      if (!customerId) {
        const email = cust?.billing_email ?? auth.user.email ?? "";
        const created = await stripe.customers.create(stripeCustomerFields(org, email));
        const link = (await loose().rpc("billing_link_customer", {
          p_org: orgId,
          p_customer: created.id,
        })) as LooseResult;
        if (link.error) return reply({ error: "Could not start checkout. Please try again." }, 503);
        customerId = created.id;
      }
      const session = await stripe.checkout.sessions.create(
        checkoutFields({
          orgId,
          customerId,
          priceId,
          planCode: plan.code,
          successUrl: `${base}/app/billing?checkout=success`,
          cancelUrl: `${base}/app/billing?checkout=cancel`,
        }),
      );
      await audit(actor, orgId, "billing_checkout_started");
      return reply({ url: session.url });
    }
    case "portal": {
      if (!isOwner) return reply({ error: "Only the practice owner can manage billing." }, 403);
      if ((await auth.db.rpc("security_require_step_up")).error)
        return reply({ error: "Please verify your identity again." }, 403);
      const base = returnBase();
      if (!base) return reply({ error: "Billing is not configured for this site." }, 503);
      const cust = await customerRow(orgId);
      if (!cust?.stripe_customer_id) return reply({ error: "No billing account yet." }, 409);
      const stripeLoad = await loadStripe();
      if (!stripeLoad.ok)
        return reply({ error: "Billing is not available right now.", code: stripeLoad.code }, 503);
      const session = await stripeLoad.stripe.billingPortal.sessions.create(
        portalFields({ customerId: cust.stripe_customer_id, returnUrl: `${base}/app/billing` }),
      );
      await audit(actor, orgId, "billing_portal_opened");
      return reply({ url: session.url });
    }
    default:
      return reply({ error: "Invalid request." }, 400);
  }
}

/**
 * Hourly job (idempotent): ends access for subscriptions past the grace period, then recounts a bounded set of
 * recently completed Tier 1 runs. billing_record_run_usage ignores claims already counted in the period.
 */
async function dailyJob(request: Request): Promise<Response> {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!serviceKey || token !== serviceKey) return reply({ error: "Unauthorized" }, 401);
  const grace = (await loose().rpc("billing_enforce_grace", {})) as LooseResult;
  const since = new Date(Date.now() - 60 * 86400_000).toISOString();
  const runs = (await loose()
    .from("audit_runs")
    .select("id")
    .eq("tier", 1)
    .eq("status", "complete")
    .gte("finished_at", since)
    .order("finished_at", { ascending: false })
    .limit(25)) as LooseResult;
  const ids = Array.isArray(runs.data) ? (runs.data as { id: string }[]).map((r) => r.id) : [];
  let recorded = 0;
  for (const id of ids) {
    const r = (await loose().rpc("billing_record_run_usage", { p_run: id })) as LooseResult;
    if (!r.error && typeof r.data === "number") recorded += r.data;
  }
  return reply({
    grace_ended: typeof grace.data === "number" ? grace.data : null,
    runs_checked: ids.length,
    claims_recorded: recorded,
  });
}

export const getHandler = () => handleBilling;
