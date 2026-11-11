import { z } from "zod";

// Static quarantine accompanies 0144; restoring access requires the SQL undo and code review.
export const ENTERPRISE_AVAILABLE = false;

export const API_SCOPES = ["audits:read", "findings:read", "reports:read"] as const;
export const WEBHOOK_EVENTS = ["report.published", "appeal.updated", "sync.failed"] as const;
export const brandSchema = z.object({
  name: z.string().trim().min(1).max(120),
  logo_data: z
    .string()
    .max(350000)
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/)
    .nullable()
    .optional(),
  primary_color: z.string().regex(/^#[0-9a-f]{6}$/i),
  accent_color: z.string().regex(/^#[0-9a-f]{6}$/i),
  custom_domain: z
    .string()
    .max(253)
    .regex(/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/)
    .nullable()
    .optional(),
  domain_verified: z.boolean().optional(),
});
export type PartnerBrand = z.infer<typeof brandSchema>;
export type EnterpriseAccount = { id: string; name: string; kind: "group" | "partner" };
export const canCreateOrganizationKey = (aal: unknown) => aal === "aal2";
export const canOpenEnterprise = (role: string | undefined, accounts: EnterpriseAccount[]) =>
  role === "admin" || accounts.length > 0;
export type ReportSummary = {
  report_id: string;
  run_id: string;
  org_id: string;
  version: number;
  published_at: string;
  opportunity: number | null;
  underpayments: number | null;
  recoverable_denials: number | null;
  findings: number;
};
export type EnterpriseClient = {
  org_id: string;
  name: string;
  is_test: boolean;
  location: string | null;
  report: ReportSummary | null;
  recovered: number;
};
export type GroupSummary = {
  clients: EnterpriseClient[];
  practices: number;
  opportunity: number | null;
  underpayments: number | null;
  recovered: number | null;
};
export function validatedBrand(value: unknown): PartnerBrand | null {
  const parsed = brandSchema.safeParse(value);
  if (!parsed.success) return null;
  const brand = parsed.data;
  // Brand headers carry white text; constrain the primary to AA contrast.
  if (contrastWithWhite(brand.primary_color) < 4.5) return null;
  return {
    ...brand,
    custom_domain:
      brand.domain_verified &&
      brand.custom_domain &&
      /^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/.test(brand.custom_domain)
        ? brand.custom_domain
        : null,
  };
}
export function contrastWithWhite(hex: string) {
  const parts = hex.slice(1).match(/../g);
  if (!parts || parts.length !== 3) return 0;
  const [r, g, b] = parts.map((p) => {
    const n = parseInt(p, 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
export function canReadKey(
  key: { org_id: string; scopes: string[]; expires_at: string; revoked_at: string | null },
  org: string,
  scope: string,
  now = Date.now(),
) {
  return (
    key.org_id === org &&
    key.scopes.includes(scope) &&
    !key.revoked_at &&
    Date.parse(key.expires_at) > now
  );
}
export const retryDelay = (attempt: number) => Math.min(3600, 60 * 2 ** Math.max(0, attempt - 1));
export function webhookPayload(event: {
  id: string;
  org_id: string;
  event: string;
  entity_id: string;
  created_at: string;
}) {
  return {
    id: event.id,
    type: event.event,
    organization_id: event.org_id,
    created_at: event.created_at,
    data: { id: event.entity_id },
  };
}
export function approvedWebhookUrl(value: string, hosts: string[]) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      u.port === "" &&
      !u.username &&
      !u.password &&
      !u.hash &&
      hosts.includes(u.hostname) &&
      /^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) &&
      !/(^|\.)(localhost|local|internal|test|invalid)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}
