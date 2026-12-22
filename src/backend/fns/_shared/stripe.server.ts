// Server-only Stripe access. The secret key is read from the environment, checked by stripeKeyPolicy, and never logged or returned.
import Stripe from "stripe";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { stripeKeyPolicy } from "@/lib/billing";

export type LooseResult = { data: unknown; error: { message?: string } | null };
type LooseQuery = PromiseLike<LooseResult> & {
  eq(column: string, value: unknown): LooseQuery;
  order(column: string, opts: { ascending: boolean }): LooseQuery;
  limit(n: number): LooseQuery;
  gte(column: string, value: unknown): LooseQuery;
  maybeSingle(): PromiseLike<LooseResult>;
};
/**
 * Billing tables are not in the generated Supabase types yet, so they are reached through this narrow surface.
 * It is only ever used with the service-role client; every table here is read or written by server code only.
 */
export type LooseClient = {
  from(table: string): {
    select(columns: string): LooseQuery;
    insert(row: Record<string, unknown>): PromiseLike<{ error: { message?: string } | null }>;
  };
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<LooseResult>;
};

export const loose = (): LooseClient => supabaseAdmin as unknown as LooseClient;

/** Engine setting read: returns the JSON value or null. */
export async function engineSetting(key: string): Promise<unknown> {
  const { data } = (await loose()
    .from("engine_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle()) as LooseResult;
  return (data as { value?: unknown } | null)?.value ?? null;
}

export type StripeLoad =
  { ok: true; stripe: Stripe; mode: "test" | "live" } | { ok: false; code: string };

/** Builds the Stripe client for Cloudflare-style runtimes: fetch transport, no node http. */
export async function loadStripe(): Promise<StripeLoad> {
  const key = process.env["STRIPE_SECRET_KEY"];
  const allowLive =
    key?.startsWith("sk_live_") || key?.startsWith("rk_live_")
      ? (await engineSetting("billing.allow_live_keys")) === true
      : false;
  const policy = stripeKeyPolicy(key, allowLive);
  if (!policy.ok) return { ok: false, code: policy.code };
  const stripe = new Stripe(key as string, { httpClient: Stripe.createFetchHttpClient() });
  return { ok: true, stripe, mode: policy.mode };
}

export { Stripe };
