import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("billing wiring", () => {
  it("records Tier 1 usage only for completed tier 1 runs, after the job finishes", () => {
    const src = read("src/backend/fns/audit-worker.server.ts");
    expect(src).toMatch(/recordTier1Usage\(db, job\.run_id\)/);
    expect(src).toMatch(/data\?\.status === "complete" && data\?\.tier === 1/);
    expect(src).toMatch(/billing_record_run_usage/);
  });

  it("runs the billing reconcile in the existing cron list", () => {
    const src = read("src/routes/api/public/cron/$job.ts");
    expect(src).toMatch(/fn: "billing", body: \{ action: "daily" \}/);
  });

  it("registers the billing service and its guard", () => {
    expect(read("src/backend/fns/registry.server.ts")).toMatch(/billing:\s*\(\)\s*=>\s*import\("\.\/billing\.server"\)/);
    const guard = read("src/backend/fns/_shared/security.server.ts");
    expect(guard).toMatch(/"billing"/);
  });

  it("requires a step-up for saving billing plans", () => {
    expect(read("src/lib/api.ts")).toContain('"admin_save_billing_plans"');
  });

  it("shows the Billing nav item and the admin plan editor", () => {
    expect(read("src/components/layout/PortalLayout.tsx")).toMatch(/to: "\/app\/billing"/);
    expect(read("src/pages/admin/ProductOperations.tsx")).toMatch(/<BillingPlansEditor \/>/);
  });

  it("reads public plans from billing_plans_public on the pricing page", () => {
    expect(read("src/pages/public/Pricing.tsx")).toContain('"billing_plans_public"');
  });

  it("exposes the billing route and the webhook route", () => {
    expect(read("src/routes/app.billing.tsx")).toMatch(/createFileRoute\("\/app\/billing"\)/);
    expect(read("src/routes/api/public/stripe-webhook.ts")).toMatch(/createFileRoute\("\/api\/public\/stripe-webhook"\)/);
  });

  it("names the Stripe secrets in the env example without values", () => {
    const env = read(".env.example");
    expect(env).toMatch(/STRIPE_SECRET_KEY/);
    expect(env).toMatch(/STRIPE_WEBHOOK_SECRET/);
    expect(env).toMatch(/VITE_STRIPE_PUBLISHABLE_KEY/);
    expect(env).not.toMatch(/sk_(test|live)_[A-Za-z0-9]{6,}/);
    expect(env).not.toMatch(/whsec_[A-Za-z0-9]{6,}/);
  });

  it("keeps both Stripe server secrets in the bundle guard", () => {
    const guard = read("tools/check-client-bundle.mjs");
    expect(guard).toContain('"STRIPE_SECRET_KEY"');
    expect(guard).toContain('"STRIPE_WEBHOOK_SECRET"');
  });

  it("pins the Stripe SDK to an exact version", () => {
    const pkg = JSON.parse(read("package.json")) as { dependencies?: Record<string, string> };
    expect(pkg.dependencies?.["stripe"]).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
